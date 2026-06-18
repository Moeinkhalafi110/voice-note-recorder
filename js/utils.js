class StringUtils {
    static normalizePersian(text) {
        if (!text) return '';
        
        const map = {
            'ي': 'ی', 'ك': 'ک', 'ة': 'ه',
            'أ': 'ا', 'إ': 'ا', 'آ': 'ا',
            'ى': 'ی', 'ؤ': 'و', 'ئ': 'ی'
        };
        
        let result = '';
        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            result += map[char] || char;
        }
        return result;
    }

    static normalizeSearch(text) {
        return this.normalizePersian(text)
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    static searchInText(text, query) {
        if (!text || !query) return false;
        return this.normalizeSearch(text).includes(this.normalizeSearch(query));
    }
}