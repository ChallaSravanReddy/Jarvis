// Command Parser - Detects intent and routes to appropriate AI function
function parseCommand(text) {
  const lowerText = text.toLowerCase().trim();
  
  // Command patterns
  const patterns = {
    summarize: /summar(y|ize|ise)|brief|overview|tldr|key points/i,
    translate: /translate|translation|convert.*to (\w+)|in (spanish|french|german|italian|portuguese|russian|japanese|chinese)/i,
    grammar: /fix|correct|grammar|proofread|spelling|check/i,
    rewrite: /rewrite|rephrase|paraphrase|reword|make it (formal|casual|professional|friendly)/i,
    write: /write|compose|create|draft|generate/i,
    chat: /.*/  // Default fallback
  };

  // Language code mapping
  const languageCodes = {
    spanish: 'es',
    french: 'fr',
    german: 'de',
    italian: 'it',
    portuguese: 'pt',
    russian: 'ru',
    japanese: 'ja',
    chinese: 'zh'
  };

  // Tone mapping
  const tones = {
    professional: 'formal',
    formal: 'formal',
    casual: 'casual',
    friendly: 'casual'
  };

  // Check each pattern
  for (const [command, pattern] of Object.entries(patterns)) {
    if (pattern.test(lowerText)) {
      const result = {
        action: command,
        text: text,
        options: {}
      };

      // Extract specific options
      if (command === 'translate') {
        // Extract target language
        const langMatch = lowerText.match(/to (\w+)|in (\w+)/);
        if (langMatch) {
          const lang = (langMatch[1] || langMatch[2]).toLowerCase();
          result.options.targetLang = languageCodes[lang] || lang.substring(0, 2);
        } else {
          result.options.targetLang = 'es'; // Default to Spanish
        }
        
        // Extract text to translate (remove command phrases)
        result.text = text.replace(/translate|to \w+|in \w+/gi, '').trim();
      }

      if (command === 'rewrite') {
        // Extract tone
        const toneMatch = lowerText.match(/make it (\w+)|(formal|casual|professional|friendly)/);
        if (toneMatch) {
          const tone = (toneMatch[1] || toneMatch[2]).toLowerCase();
          result.options.tone = tones[tone] || 'formal';
        } else {
          result.options.tone = 'formal';
        }
        
        // Extract text to rewrite
        result.text = text.replace(/rewrite|rephrase|make it \w+/gi, '').trim();
      }

      if (command === 'write') {
        // Extract writing prompt
        result.text = text.replace(/write|compose|create|draft|generate/gi, '').trim();
      }

      if (command === 'grammar') {
        // Extract text to proofread
        result.text = text.replace(/fix|correct|grammar|proofread|spelling|check/gi, '').trim();
      }

      if (command === 'summarize') {
        // Extract text to summarize (if provided in command)
        const textMatch = text.match(/summar(y|ize|ise)\s+(.+)/i);
        if (textMatch && textMatch[2]) {
          result.text = textMatch[2].trim();
        }
        // Otherwise, it will use page content
      }

      return result;
    }
  }

  // Default to chat
  return {
    action: 'chat',
    text: text,
    options: {}
  };
}

// Detect command from context menu action
function parseContextMenuCommand(action, text) {
  const commandMap = {
    summarize: { action: 'summarize', options: {} },
    translate: { action: 'translate', options: { targetLang: 'es' } },
    grammar: { action: 'grammar', options: {} },
    rephrase: { action: 'rewrite', options: { tone: 'formal' } },
    chat: { action: 'chat', options: {} }
  };

  return {
    ...commandMap[action],
    text: text
  };
}

// Extract entities from text
function extractEntities(text) {
  const entities = {
    languages: [],
    tones: [],
    actions: []
  };

  // Language detection
  const languagePattern = /(spanish|french|german|italian|portuguese|russian|japanese|chinese)/gi;
  const languages = text.match(languagePattern);
  if (languages) {
    entities.languages = [...new Set(languages.map(l => l.toLowerCase()))];
  }

  // Tone detection
  const tonePattern = /(formal|casual|professional|friendly)/gi;
  const tones = text.match(tonePattern);
  if (tones) {
    entities.tones = [...new Set(tones.map(t => t.toLowerCase()))];
  }

  // Action detection
  const actionPattern = /(write|summarize|translate|rewrite|fix|correct)/gi;
  const actions = text.match(actionPattern);
  if (actions) {
    entities.actions = [...new Set(actions.map(a => a.toLowerCase()))];
  }

  return entities;
}

// Get command suggestions based on input
function getCommandSuggestions(partialText) {
  const suggestions = [
    { command: 'summarize', example: 'Summarize this page' },
    { command: 'translate', example: 'Translate to Spanish' },
    { command: 'grammar', example: 'Fix grammar in this text' },
    { command: 'rewrite', example: 'Rewrite this professionally' },
    { command: 'write', example: 'Write an email about...' },
    { command: 'chat', example: 'How can I help you today?' }
  ];

  if (!partialText) {
    return suggestions;
  }

  const lowerText = partialText.toLowerCase();
  return suggestions.filter(s => 
    s.command.includes(lowerText) || s.example.toLowerCase().includes(lowerText)
  );
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseCommand, parseContextMenuCommand, extractEntities, getCommandSuggestions };
}