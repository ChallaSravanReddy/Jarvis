// Environment configuration
class Config {
  constructor() {
    // In Chrome Extensions, we'll use chrome.storage.sync for production
    // For development, you can use .env file with a bundler like webpack + dotenv
    this.config = {
      // Default configuration
      OPENAI_API_KEY: '',
      GOOGLE_AI_API_KEY: '',
      ANTHROPIC_API_KEY: '',
      API_BASE_URL: 'https://api.openai.com/v1', // Default to OpenAI
      // Add other default configurations here
    };
  }

  // Load configuration from chrome.storage
  async load() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(null, (items) => {
        if (chrome.runtime.lastError) {
          console.warn('Error loading config from storage:', chrome.runtime.lastError);
        } else {
          this.config = { ...this.config, ...items };
        }
        resolve(this.config);
      });
    });
  }

  // Save configuration to chrome.storage
  async save(newConfig) {
    this.config = { ...this.config, ...newConfig };
    return new Promise((resolve) => {
      chrome.storage.sync.set(this.config, () => {
        if (chrome.runtime.lastError) {
          console.error('Error saving config:', chrome.runtime.lastError);
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });
  }

  // Get a config value
  get(key) {
    return this.config[key];
  }

  // Set a config value
  async set(key, value) {
    this.config[key] = value;
    return this.save({ [key]: value });
  }
}

// Export a singleton instance
export const config = new Config();

// Initialize the config
export async function initConfig() {
  await config.load();
  return config;
}
