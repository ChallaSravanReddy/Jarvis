// aiAdapter: abstracts Chrome Built-in AI APIs (Gemini Nano) and provides a network fallback.
// The adapter prefers the built-in `chrome.ai` surface. If unavailable, it attempts to
// call a configured network API (e.g., Gemini Developer API). Network fallback requires
// a key stored in chrome.storage (key: 'geminiApiKey' or 'fallbackApiKey').

const DEFAULT_FALLBACK_HOST = 'https://generativelanguage.googleapis.com/v1beta'; // Gemini API base URL

const aiAdapter = {
  builtInAvailable: false,

  async init() {
    try {
      // First check if chrome.ai namespace exists
      if (!window.chrome || !chrome.ai) {
        console.log('Chrome AI APIs not found. chrome.ai namespace is unavailable.');
        this.builtInAvailable = false;
        return;
      }

      // Check individual APIs and log their availability
      const apiStatus = {
        writer: !!chrome.ai.writer,
        rewriter: !!chrome.ai.rewriter,
        proofreader: !!chrome.ai.proofreader,
        translator: !!chrome.ai.translator,
        summarizer: !!chrome.ai.summarizer,
        prompt: !!chrome.ai.prompt
      };

      console.log('Chrome AI API Status:', apiStatus);

      // Check if at least one API is available
      this.builtInAvailable = Object.values(apiStatus).some(status => status === true);

      // If no APIs are available but chrome.ai exists, might need experimental flags
      if (!this.builtInAvailable && chrome.ai) {
        console.log('Chrome AI namespace exists but no APIs are available. Please check:',
          '\n1. Chrome version (Canary required)',
          '\n2. Experimental Web Platform features flag',
          '\n3. Extension has experimental-ai permission');
      }

      console.log('Built-in AI availability:', this.builtInAvailable);
    } catch (e) {
      console.error('Error checking AI availability:', e);
      this.builtInAvailable = false;
    }
  },

  // Utility to get fallback API key and base URL from storage
  async _getFallbackConfig() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['geminiApiKey', 'fallbackApiKey', 'apiBaseUrl'], (items) => {
        resolve({
          apiKey: items.geminiApiKey || items.fallbackApiKey || null,
          baseUrl: items.apiBaseUrl || DEFAULT_FALLBACK_HOST
        });
      });
    });
  },

  // Generic network POST helper
  async _postToFallback(path, body) {
    const cfg = await this._getFallbackConfig();
    if (!cfg.apiKey) {
      throw new Error('No fallback API key configured. Please set a fallback key in extension settings.');
    }

    const url = `${cfg.baseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Fallback API error: ${res.status} ${res.statusText} ${text}`);
    }

    return res.json();
  },

  async _withRetry(operation, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        if (attempt === maxRetries) throw error;
        
        // Wait before retry (exponential backoff)
        await new Promise(resolve => 
          setTimeout(resolve, Math.min(1000 * Math.pow(2, attempt), 10000))
        );
      }
    }
  },

  _handleApiError(error, apiName) {
    console.error(`${apiName} API error:`, error);
    
    let errorType = 'API_ERROR';
    let suggestion = '';

    if (!this.builtInAvailable) {
      errorType = 'BUILTIN_AI_UNAVAILABLE';
      suggestion = 'Please ensure:\n' +
        '1. You are using Chrome Canary\n' +
        '2. Experimental Web Platform features are enabled (chrome://flags)\n' +
        '3. The extension has the experimental-ai permission';
    } else if (error.message.includes('network')) {
      errorType = 'NETWORK_ERROR';
      suggestion = 'Check your internet connection or API key configuration.';
    } else {
      suggestion = 'An unexpected error occurred. Try again or check browser console for details.';
    }
    
    throw {
      error: error.message,
      type: errorType,
      api: apiName,
      suggestion: suggestion
    };
  },

  async generate(prompt, opts = {}) {
    if (this.builtInAvailable && chrome.ai && chrome.ai.writer) {
      return chrome.ai.writer.generate({ prompt, ...opts });
    }

    // Fallback: call network writer endpoint (developer to implement)
    return this._withRetry(() => this._postToFallback('/writer/generate', { prompt, options: opts }));
  },

  async rewrite(text, opts = {}) {
    if (this.builtInAvailable && chrome.ai && chrome.ai.rewriter) {
      return chrome.ai.rewriter.rewrite({ text, ...opts });
    }

    return this._withRetry(() => this._postToFallback('/rewriter', { text, options: opts }));
  },

  async proofread(text, opts = {}) {
    if (this.builtInAvailable && chrome.ai && chrome.ai.proofreader) {
      return chrome.ai.proofreader.proofread({ text, ...opts });
    }

    return this._withRetry(() => this._postToFallback('/proofread', { text, options: opts }));
  },

  async translate(text, targetLanguage, opts = {}) {
    if (this.builtInAvailable && chrome.ai && chrome.ai.translator) {
      return chrome.ai.translator.translate({ text, targetLanguage, ...opts });
    }

    return this._withRetry(() => this._postToFallback('/translate', { text, targetLanguage, options: opts }));
  },

  async summarize(text, opts = {}) {
    if (this.builtInAvailable && chrome.ai && chrome.ai.summarizer) {
      return chrome.ai.summarizer.summarize({ text, ...opts });
    }

    return this._withRetry(() => this._postToFallback('/summarize', { text, options: opts }));
  },

  async prompt(promptText, opts = {}) {
    if (this.builtInAvailable && chrome.ai && chrome.ai.prompt) {
      return chrome.ai.prompt({ prompt: promptText, ...opts });
    }

    return this._withRetry(() => this._postToFallback('/prompt', { prompt: promptText, options: opts }));
  },

  // 1. Multimodal Support for Prompt API
  async promptWithMedia(options) {
    const { prompt, image, audio, video } = options;
    if (this.builtInAvailable && chrome.ai?.prompt) {
      return chrome.ai.prompt({
        prompt,
        image,    // Base64 or Blob
        audio,    // Base64 or Blob
        video,    // Base64 or Blob
        maxTokens: options.maxTokens || 1000
      });
    }
    return this._postToFallback('/prompt/multimodal', options);
  },

  // 2. Enhanced Writer with Templates
  async writeWithTemplate(options) {
    const { template, variables, style, format, length } = options;
    if (this.builtInAvailable && chrome.ai?.writer) {
      return chrome.ai.writer.generate({
        template,
        variables,
        style: style || 'professional',  // professional, casual, academic
        format: format || 'paragraph',   // paragraph, bullet-points, code
        length: length || 'medium'       // short, medium, long
      });
    }
    return this._postToFallback('/writer/template', options);
  },

  // 3. Advanced Summarization
  async summarizeWithFocus(options) {
    const { text, focus, format, length } = options;
    if (this.builtInAvailable && chrome.ai?.summarizer) {
      return chrome.ai.summarizer.summarize({
        text,
        focus: focus || 'key_points',    // key_points, technical, narrative
        format: format || 'paragraph',    // paragraph, bullets, headline
        length: length || 'medium'        // short, medium, long
      });
    }
    return this._postToFallback('/summarizer/focused', options);
  },

  // 4. Context-Aware Translation
  async translateWithContext(options) {
    const { text, targetLanguage, context, preserveFormatting } = options;
    if (this.builtInAvailable && chrome.ai?.translator) {
      return chrome.ai.translator.translate({
        text,
        targetLanguage,
        context,                // Optional context to improve translation
        preserveFormatting,     // Keep original formatting
        terminology: options.terminology || {} // Custom term translations
      });
    }
    return this._postToFallback('/translator/context', options);
  },

  // 5. Enhanced Proofreading
  async proofreadWithStyle(options) {
    const { text, style, checkList } = options;
    if (this.builtInAvailable && chrome.ai?.proofreader) {
      return chrome.ai.proofreader.proofread({
        text,
        style: style || 'standard',      // standard, academic, technical
        checks: checkList || [           // What to check for
          'grammar',
          'spelling',
          'punctuation',
          'style',
          'consistency'
        ]
      });
    }
    return this._postToFallback('/proofreader/style', options);
  },

  _progressCallbacks: new Set(),

  onProgress(callback) {
    this._progressCallbacks.add(callback);
    return () => this._progressCallbacks.delete(callback);
  },

  _updateProgress(status) {
    for (const callback of this._progressCallbacks) {
      callback(status);
    }
  }
};

// Initialize on load
aiAdapter.init();

export default aiAdapter;

// Add to commandParser.js
import aiAdapter from './aiAdapter.js';

export class CommandParser {
  constructor() {
    this.commands = {
      summarize: {
        patterns: ['summarize', 'summary', 'tldr'],
        handler: async (text, opts) => aiAdapter.summarizeWithFocus({
          text,
          focus: this._detectFocus(text),
          ...opts
        })
      },
      translate: {
        patterns: ['translate to', 'translate into', 'in'],
        handler: async (text, targetLang, opts) => aiAdapter.translateWithContext({
          text,
          targetLanguage: this._normalizeLanguage(targetLang),
          ...opts
        })
      },
      // Add more command patterns...
    };
  }

  // Helper methods for command parsing
  _detectFocus(text) {
    if (text.includes('technical')) return 'technical';
    if (text.includes('story')) return 'narrative';
    return 'key_points';
  }

  _normalizeLanguage(lang) {
    // Map common language inputs to ISO codes
    const langMap = {
      'english': 'en',
      'spanish': 'es',
      // Add more...
    };
    return langMap[lang.toLowerCase()] || lang;
  }
}
