use axum::{Json, extract::State, http::StatusCode};

use crate::{
    agents::provider_agent,
    model_state::AppState,
    models::{provider_request::ProviderTestRequest, provider_response::ProviderTestResponse},
};

//Validation JSON schema handler
pub async fn validate_provider(
    State(state): State<AppState>,
    Json(request): Json<ProviderTestRequest>,
) -> Result<Json<ProviderTestResponse>, (StatusCode, String)> {
    if request.api_key.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "API key cannot be empty".to_string(),
        ));
    }

    if request.model.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "Model name cannot be empty".to_string(),
        ));
    }

    let provider = request.provider.trim().to_lowercase();

    if !["openai", "claude", "gemini", "deepseek"].contains(&provider.as_str()) {
        return Err((StatusCode::BAD_REQUEST, "Unsupported provider".to_string()));
    }

    tracing::info!("Calling Validate provider agent tool");
    let result = provider_agent::validate_provider(
        &state.openai,
        &state.model,
        provider,
        request.api_key,
        request.model,
    )
    .await
    .map_err(|error| {
        let error_message = error
            .chain()
            .find_map(|cause| {
                let message = cause.to_string();
                serde_json::from_str::<serde_json::Value>(&message)
                    .ok()?
                    .get("error")?
                    .get("message")?
                    .as_str()
                    .map(String::from)
            })
            .unwrap_or_else(|| error.to_string());

        tracing::error!("{}", error_message);

        (StatusCode::BAD_GATEWAY, error_message)
    })?;

    Ok(Json(result))
}
