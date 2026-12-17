use anyhow::{Context, Result};
use std::env;

pub struct AppConfig {
    pub openai_api_key: String,
    pub openai_model: String,
    pub server_host: String,
    pub server_port: String,
}

//load enviroment variable
pub fn load() -> Result<AppConfig> {
    dotenvy::dotenv().ok();
    let openai_api_key =
        env::var("OPENAI_API_KEY").context("OPENAI_API_KEY is missing from environment")?;
    let openai_model =
        env::var("OPENAI_MODEL").context("OPENAI_MODEL is missing from environment")?;
    let server_host = env::var("SERVER_HOST").context("SERVER_HOST is missing from environment")?;
    let server_port = env::var("SERVER_PORT").context("SERVER_PORT is missing from environment")?;

    //Load Appconfig with required env variable
    Ok(AppConfig {
        openai_api_key,
        openai_model,
        server_host,
        server_port,
    })
}
