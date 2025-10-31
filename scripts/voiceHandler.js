// Voice Handler - Manages speech recognition and synthesis
class VoiceHandler {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.synthesis = window.speechSynthesis;
    this.onResult = null;
    this.onError = null;
    this.onStart = null;
    this.onEnd = null;
  }

  // Check if speech recognition is supported
  isSupported() {
    return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
  }

  // Initialize speech recognition
  initialize(options = {}) {
    if (!this.isSupported()) {
      console.error('Speech recognition not supported');
      return false;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = new SpeechRecognition();
    
    // Configure recognition
    this.recognition.continuous = options.continuous || false;
    this.recognition.interimResults = options.interimResults || false;
    this.recognition.lang = options.lang || 'en-US';
    this.recognition.maxAlternatives = options.maxAlternatives || 1;

    // Setup event handlers
    this.recognition.onstart = () => {
      this.isListening = true;
      console.log('Voice recognition started');
      if (this.onStart) this.onStart();
    };

    this.recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      const transcript = result[0].transcript;
      const confidence = result[0].confidence;
      
      console.log('Voice input:', transcript, 'Confidence:', confidence);
      
      if (this.onResult) {
        this.onResult(transcript, confidence);
      }
    };

    this.recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      this.isListening = false;
      
      if (this.onError) {
        this.onError(event.error, this.getErrorMessage(event.error));
      }
    };

    this.recognition.onend = () => {
      this.isListening = false;
      console.log('Voice recognition ended');
      if (this.onEnd) this.onEnd();
    };

    return true;
  }

  // Start listening
  start() {
    if (!this.recognition) {
      this.initialize();
    }
    
    if (this.isListening) {
      console.warn('Already listening');
      return;
    }

    try {
      this.recognition.start();
    } catch (error) {
      console.error('Failed to start recognition:', error);
      if (this.onError) {
        this.onError('start-failed', 'Failed to start voice recognition');
      }
    }
  }

  // Stop listening
  stop() {
    if (!this.recognition || !this.isListening) {
      return;
    }

    try {
      this.recognition.stop();
    } catch (error) {
      console.error('Failed to stop recognition:', error);
    }
  }

  // Abort listening
  abort() {
    if (!this.recognition) {
      return;
    }

    try {
      this.recognition.abort();
      this.isListening = false;
    } catch (error) {
      console.error('Failed to abort recognition:', error);
    }
  }

  // Text-to-Speech
  speak(text, options = {}) {
    if (!this.synthesis) {
      console.error('Speech synthesis not supported');
      return false;
    }

    // Cancel any ongoing speech
    this.synthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    
    // Configure utterance
    utterance.rate = options.rate || 1.0;
    utterance.pitch = options.pitch || 1.0;
    utterance.volume = options.volume || 1.0;
    utterance.lang = options.lang || 'en-US';

    // Select voice if specified
    if (options.voice) {
      const voices = this.synthesis.getVoices();
      const selectedVoice = voices.find(v => 
        v.name === options.voice || v.lang === options.voice
      );
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
    }

    // Event handlers
    utterance.onstart = () => {
      console.log('Speech started');
      if (options.onStart) options.onStart();
    };

    utterance.onend = () => {
      console.log('Speech ended');
      if (options.onEnd) options.onEnd();
    };

    utterance.onerror = (event) => {
      console.error('Speech error:', event.error);
      if (options.onError) options.onError(event.error);
    };

    // Speak
    this.synthesis.speak(utterance);
    return true;
  }

  // Stop speaking
  stopSpeaking() {
    if (this.synthesis) {
      this.synthesis.cancel();
    }
  }

  // Get available voices
  getVoices() {
    if (!this.synthesis) {
      return [];
    }
    return this.synthesis.getVoices();
  }

  // Get error message
  getErrorMessage(error) {
    const messages = {
      'no-speech': 'No speech detected. Please try again.',
      'aborted': 'Speech recognition was aborted.',
      'audio-capture': 'No microphone found or access denied.',
      'network': 'Network error occurred.',
      'not-allowed': 'Microphone access denied.',
      'service-not-allowed': 'Speech service not allowed.',
      'bad-grammar': 'Grammar error.',
      'language-not-supported': 'Language not supported.'
    };

    return messages[error] || `Unknown error: ${error}`;
  }

  // Check microphone permission
  async checkMicrophonePermission() {
    try {
      const result = await navigator.permissions.query({ name: 'microphone' });
      return result.state; // 'granted', 'denied', or 'prompt'
    } catch (error) {
      console.error('Error checking microphone permission:', error);
      return 'unknown';
    }
  }

  // Request microphone permission
  async requestMicrophonePermission() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      return true;
    } catch (error) {
      console.error('Microphone permission denied:', error);
      return false;
    }
  }
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = VoiceHandler;
}