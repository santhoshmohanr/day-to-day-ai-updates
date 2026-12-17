use std::{sync::Arc, time::Instant};

use anyhow::{Result, anyhow};
use rig_agent::AgentBuilder;
use rig_core::providers::openai::OpenAI;
use tokio::sync::Mutex;

use crate::{
    agents::provider_model_validation_tools::ProviderValidationTool,
    models::provider_response::ProviderTestResponse,
};

pub async fn validate_provider(
    openai: &OpenAI,
    agent_model: &str,
    provider: String,
    api_key: String,
    model: String,
) -> Result<ProviderTestResponse> {
    tracing::info!("Making OpenAI call for agent loop");
    //This result is shared between the tool and API handler
    let tool_result = Arc::new(Mutex::new(None));

    //Create tool with private credentials
    let validation_tool = ProviderValidationTool::new(
        provider.clone(),
        api_key,
        model.clone(),
        tool_result.clone(),
    );

    let agent_start = Instant::now();
    tracing::info!("Starting agent execution");

    //Create OpenAI agent.
    let agent = AgentBuilder::new(openai.completion(agent_model.to_string()))
        .preamble(
            "you are a provider configuration validation agent. \
        You have one tool name verify_provider_config. \
        When asked to validate a provider configuration, \
        You MUST call this tool. Do not guess whether credentails \
        or models are valid. Report only the result returned by the tool. \
        If one attempt failed retry one more attempt and return the result.",
        )
        .tool(validation_tool)
        .name("Provider Validation Agent")
        .build();

    //API key is deliberately excluded from this prompt.
    let prompt = format!(
        "Validate the configuration for provider '{}' \
        and model '{}'. Call verify_provider_cofig now.",
        provider, model
    );

    //Execute the agent and its tool-calling loop
    let agent_execution = agent.prompt(prompt).max_turns(4).await;
    let agent_duration = agent_start.elapsed();
    match &agent_execution {
        Ok(res) => {

            tracing::info!("-------------------------AI Agent Metrics -------------------");
            let usage = res.usage;
            tracing::info!(
                target: "agent_metrics",
                "Agent execution completed | duration_ms={}",
                agent_duration.as_millis()
            );
            tracing::info!(
                "Input Toekn : {}, Output Token : {}, cached: {:?}",
                usage.input_tokens.unwrap_or(0),
                usage.output_tokens.unwrap_or(0),
                usage.cached_input_tokens,
            );
            tracing::info!("---------------------------------------------------------");

        }
        Err(_) => {}
    }

    tracing::info!("Model response");

    //Retrieve the actual tool result
    let result = tool_result.lock().await.take();

    match result {
        Some(validation_result) => {
            tracing::info!("Agent call success");
            Ok(validation_result)
        }
        None => match agent_execution {
            Ok(_) => {
                tracing::info!("Agent completed without executing validation tool");
                Err(anyhow!("Agent completed without executing validation tool"))
            }
            Err(error) => {
                tracing::info!("Agent execution failed: {error}");
                Err(anyhow!("Agent execution failed: {error}"))
            }
        },
    }
}
