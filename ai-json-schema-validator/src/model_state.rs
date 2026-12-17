use rig::providers::openai::OpenAI;
use std::sync::Arc;

use crate::config::AppConfig;

#[derive(Debug, Clone)]
pub struct AppState {
    pub openai: Arc<OpenAI>,
    pub model: Arc<String>,
}

impl AppState {
    pub fn new_open_ai_client(app_config: &AppConfig) -> Self {
        let openai = Arc::new(OpenAI::new(&app_config.openai_api_key));

        Self {
            openai,
            model: Arc::new(app_config.openai_model.clone()),
        }
    }
}
