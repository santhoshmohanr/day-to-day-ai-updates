use tokio::net::TcpListener;
use tracing_subscriber::EnvFilter;

use crate::model_state::AppState;

mod agents;
mod config;
mod handlers;
mod model_state;
mod models;
mod routes;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    //load the environment variable into app config
    let app_config = config::load()?;

    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let app_state = AppState::new_open_ai_client(&app_config);

    // Configure API routes
    let app = routes::create_router(app_state);
    let address = format!("{}:{}", app_config.server_host, app_config.server_port,);

    let listener = TcpListener::bind(&address).await?;

    tracing::info!("Server running at http://{}", address);

    axum::serve(listener, app).await?;

    Ok(())
}
