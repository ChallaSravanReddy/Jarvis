const DEFAULT_FALLBACK_HOST = 'https://generativelanguage.googleapis.com/v1beta';

// AI Handler - Manages all AI API calls
class AIHandler {
  constructor() {
    this.sessions = {};
  }

  // Check API Availability
  async checkAvailability(apiName) {
    try {
      if (!chrome.ai || !chrome.ai[apiName]) {
        return { available: false, reason: 'API not supported' };
      }
      
      const capabilities = await chrome.ai[apiName].capabilities();
      return capabilities;
    } catch (error) {
      console.error(`Error checking ${apiName} availability:`, error);
      return { available: false, reason: error.message };
    }
  }

  // Writer API
  async write(prompt, options = {}) {
    try {
      const availability = await this.checkAvailability('writer');
      
      if (availability.available === 'no') {
        return this.fallbackWrite(prompt);
      }
      
      if (!this.sessions.writer) {
        this.sessions.writer = await chrome.ai.writer.create(options);
      }
      
      const result = await this.sessions.writer.write(prompt);
      return result;
    } catch (error) {
      console.error('Writer error:', error);
      return this.fallbackWrite(prompt);
    }
  }

  // Rewriter API
  async rewrite(text, options = {}) {
    try {
      const availability = await this.checkAvailability('rewriter');
      
      if (availability.available === 'no') {
        return this.fallbackRewrite(text, options.tone);
      }
      
      const rewriter = await chrome.ai.rewriter.create({
        tone: options.tone || 'as-is',
        length: options.length || 'as-is'
      });
      
      const result = await rewriter.rewrite(text);
      return result;
    } catch (error) {
      console.error('Rewriter error:', error);
      return this.fallbackRewrite(text, options.tone);
    }
  }

  // Summarizer API
  async summarize(text, options = {}) {
    try {
      const availability = await this.checkAvailability('summarizer');
      
      if (availability.available === 'no') {
        return this.fallbackSummarize(text);
      }
      
      const summarizer = await chrome.ai.summarizer.create({
        type: options.type || 'key-points',
        format: options.format || 'plain-text',
        length: options.length || 'short'
      });
      
      const result = await summarizer.summarize(text);
      return result;
    } catch (error) {
      console.error('Summarizer error:', error);
      return this.fallbackSummarize(text);
    }
  }

  // Translator API
  async translate(text, targetLang, sourceLang = 'en') {
    try {
      const availability = await this.checkAvailability('translator');
      
      if (availability.available === 'no') {
        return this.fallbackTranslate(text, targetLang);
      }
      
      const translator = await chrome.ai.translator.create({
        sourceLanguage: sourceLang,
        targetLanguage: targetLang
      });
      
      const result = await translator.translate(text);
      return result;
    } catch (error) {
      console.error('Translator error:', error);
      return this.fallbackTranslate(text, targetLang);
    }
  }

  // Language Model (Chat) API
  async chat(message, options = {}) {
    try {
      if (!chrome.ai || !chrome.ai.languageModel) {
        return this.fallbackChat(message);
      }
      
      const availability = await chrome.ai.languageModel.capabilities();
      
      if (availability.available === 'no') {
        return this.fallbackChat(message);
      }
      
      if (!this.sessions.chat) {
        this.sessions.chat = await chrome.ai.languageModel.create({
          systemPrompt: options.systemPrompt || 'You are Jarvis, a helpful AI assistant.'
        });
      }
      
      const result = await this.sessions.chat.prompt(message);
      return result;
    } catch (error) {
      console.error('Chat error:', error);
      return this.fallbackChat(message);
    }
  }

  // Fallback Methods using network API
  async fallbackWrite(prompt) {
    try {
      const response = await fetch(`${DEFAULT_FALLBACK_HOST}/models/gemini-pro:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getApiKey()}`
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }]
        })
      });
      
      if (!response.ok) throw new Error('Network response was not ok');
      const data = await response.json();
      return data.candidates[0].content.parts[0].text;
    } catch (error) {
      console.error('Fallback API error:', error);
      return `I understand you want me to write about "${prompt}". Let me help you with that.`;
    }
  }

  async fallbackRewrite(text, tone) {
    try {
      const prompt = `Please rewrite the following text in a ${tone || 'standard'} tone:\n\n${text}`;
      return this.fallbackWrite(prompt);
    } catch (error) {
      console.error('Fallback rewrite error:', error);
      return text;
    }
  }

  async fallbackSummarize(text) {
    try {
      const prompt = `Please summarize the following text:\n\n${text}`;
      return this.fallbackWrite(prompt);
    } catch (error) {
      console.error('Fallback summarize error:', error);
      const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
      return sentences.slice(0, Math.min(3, Math.ceil(sentences.length / 3))).join(' ');
    }
  }

  async fallbackTranslate(text, targetLang) {
    try {
      const languages = {
        es: 'Spanish', fr: 'French', de: 'German', it: 'Italian',
        pt: 'Portuguese', ru: 'Russian', ja: 'Japanese', zh: 'Chinese'
      };
      const langName = languages[targetLang] || targetLang;
      const prompt = `Please translate the following text to ${langName}:\n\n${text}`;
      return this.fallbackWrite(prompt);
    } catch (error) {
      console.error('Fallback translate error:', error);
      return text;
    }
  }

  async fallbackChat(message) {
    try {
      return this.fallbackWrite(message);
    } catch (error) {
      console.error('Fallback chat error:', error);
      const responses = {
        'hello': 'Hello! I\'m Jarvis. How can I help you today?',
        'how are you': 'I\'m doing great! Ready to assist you.',
        'help': 'I can help with writing, summarizing, translating, and more. Try asking me to do something!',
        'default': 'I understand. How can I help you with that?'
      };
      
      const lowerMessage = message.toLowerCase();
      for (const [key, response] of Object.entries(responses)) {
        if (lowerMessage.includes(key)) {
          return response;
        }
      }
      return responses.default;
    }
  }

  // Helper method to get API key from storage
  async getApiKey() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['geminiApiKey'], (items) => {
        resolve(items.geminiApiKey || '');
      });
    });
  }

  // Cleanup
  async cleanup() {
    for (const [key, session] of Object.entries(this.sessions)) {
      if (session && session.destroy) {
        await session.destroy();
      }
    }
    this.sessions = {};
  }
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AIHandler;
}