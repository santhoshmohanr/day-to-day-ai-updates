use axum::{
    Json, Router,
    routing::{get, post},
};

use tower_http::{cors::CorsLayer, trace::TraceLayer};

use crate::{handlers::provider_handler, model_state::AppState};

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "UP",
        "service": "ai-json-schema-validator"
    }))
}

//map router with handler method
pub fn create_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route(
            "/api/v1/providers/test",
            post(provider_handler::validate_provider),
        )
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
