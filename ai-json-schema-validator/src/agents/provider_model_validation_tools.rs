use reqwest::{Client, StatusCode};
use rig_core::tool::Tool;
use serde::Deserialize;
use serde_json::{Value, json};
use std::{convert::Infallible, sync::Arc};
use tokio::sync::Mutex;

use crate::models::provider_response::ProviderTestResponse;

#[derive(Debug, Deserialize)]
pub struct EmptyArgs {}

#[derive(Debug, Clone)]
pub struct ProviderValidationTool {
    provider: String,
    api_key: String,
    model: String,
    client: Client,
    result: Arc<Mutex<Option<ProviderTestResponse>>>,
}

impl ProviderValidationTool {
    pub fn new(
        provider: String,
        api_key: String,
        model: String,
        result: Arc<Mutex<Option<ProviderTestResponse>>>,
    ) -> Self {
        //Client setup with timeout
        let client = Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()
            .expect("HTTP client initialization failed");

        Self {
            provider,
            api_key,
            model,
            client: client,
            result,
        }
    }

    async fn validate(&self) -> ProviderTestResponse {
        //Extracting URL and Respective authentication mode
        //Add API key as bearer toekn or API Header as x-api-key
        let (url, provider_type) = match self.provider.as_str() {
            "openai" => ("https://api.openai.com/v1/models", "bearer"),
            "deepseek" => ("https://api.deepseek.com/models", "bearer"),
            "claude" => ("https://api.anthropic.com/v1/models", "anthropic"),
            "gemini" => (
                "https://generativelanguage.googleapis.com/v1beta/models",
                "gemini",
            ),
            _ => return self.failure(None, None, "unsupported provider"),
        };

        let mut request = self.client.get(url);

        //Add API key into request based on provider type
        request = match provider_type {
            "bearer" => request.bearer_auth(&self.api_key.clone()),
            "anthropic" => request.header("x-api-key", &self.api_key),
            "gemini" => request.query(&[("key", &self.api_key)]),
            _ => request,
        };

        let response = match request.send().await {
            Ok(response) => response,
            Err(error) => {
                return self.failure(
                    None,
                    None,
                    format!("Could not connect to provider. Error {}", error).as_str(),
                );
            }
        };

        let status = response.status();

        if status == StatusCode::UNAUTHORIZED {
            return self.failure(
                Some(false),
                None,
                "Invalid API key or authentication credentails",
            );
        }

        if status == StatusCode::FORBIDDEN {
            return self.failure(
                Some(true),
                None,
                "Authentication accepted, but provider denied permission",
            );
        }

        if !status.is_success() {
            return self.failure(None, None, "Provider API returned an unsuccessful response");
        }

        let body: Value = match response.json().await {
            Ok(body) => body,
            Err(_) => {
                return self.failure(Some(true), None, "Could not parse provider response");
            }
        };

        let model_available = match provider_type {
            "gemini" => body["models"].as_array().map(|models| {
                models.iter().any(|item| {
                    item["name"]
                        .as_str()
                        .map(|name| name.strip_prefix("models/").unwrap_or(name) == self.model)
                        .unwrap_or(false)
                })
            }),
            _ => body["data"].as_array().map(|models| {
                models
                    .iter()
                    .any(|item| item["id"].as_str() == Some(self.model.as_str()))
            }),
        };

        match model_available {
            Some(true) => ProviderTestResponse {
                success: true,
                provider: self.provider.clone(),
                model: self.model.clone(),
                authentication_valid: Some(true),
                model_available: Some(true),
                message: format!("provider configuration verified successfully"),
            },
            Some(false) => self.failure(
                Some(true),
                Some(false),
                "API key is valid, but the requested model was not found",
            ),
            None => self.failure(
                Some(false),
                None,
                "Provider response did not contain model list",
            ),
        }
    }

    fn failure(
        &self,
        authentication_valid: Option<bool>,
        model_available: Option<bool>,
        message: &str,
    ) -> ProviderTestResponse {
        ProviderTestResponse {
            success: false,
            provider: self.provider.clone(),
            model: self.model.clone(),
            authentication_valid,
            model_available,
            message: message.to_string(),
        }
    }
}

impl Tool for ProviderValidationTool {
    const NAME: &'static str = "verify-provider-config";

    type Args = EmptyArgs;
    type Output = ProviderTestResponse;
    type Error = Infallible;

    fn description(&self) -> String {
        "Verify the configured provider's API key and model availability. \
        The backend has securely supplied the credentials. \
        Execute this tool to perform the actual verification"
            .to_string()
    }

    fn parameters(&self) -> serde_json::Value {
        json!({
            "type": "object",
            "properties": {},
            "required": [],
            "additionalProperties": false,
        })
    }

    async fn call(
        &self,
        _context: &mut rig_core::tool::ToolContext,
        _args: Self::Args,
    ) -> Result<Self::Output, Self::Error> {
        let result = self.validate().await;

        *self.result.lock().await = Some(result.clone());

        Ok(result)
    }
}
