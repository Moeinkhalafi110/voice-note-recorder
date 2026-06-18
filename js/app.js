(function() {
    'use strict';

    // ==========================================
    // DOM Elements
    // ==========================================
    const elements = {
        statusText: document.getElementById('statusText'),
        statusBox: document.getElementById('statusBox'),
        recognizedText: document.getElementById('recognizedText'),
        notesContainer: document.getElementById('notesContainer'),
        searchInput: document.getElementById('searchInput'),
        startBtn: document.getElementById('startBtn'),
        stopBtn: document.getElementById('stopBtn'),
        saveBtn: document.getElementById('saveBtn'),
        downloadBtn: document.getElementById('downloadBtn'),
        themeToggle: document.getElementById('themeToggle'),
        modalOverlay: document.getElementById('modalOverlay'),
        modalIcon: document.getElementById('modalIcon'),
        modalMessage: document.getElementById('modalMessage'),
        modalConfirm: document.getElementById('modalConfirm'),
        modalCancel: document.getElementById('modalCancel')
    };

    // ==========================================
    // State
    // ==========================================
    const state = {
        isRecording: false,
        currentText: '',
        notes: [],
        hasAudio: false,
        audioUrl: null,
        audioBlob: null
    };

    // ==========================================
    // Storage
    // ==========================================
    const STORAGE_KEY = 'voiceNotes';

    function loadNotes() {
        try {
            const data = localStorage.getItem(STORAGE_KEY);
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    }

    function saveNotes(notes) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    }

    function addNote(text) {
        if (!text || !text.trim()) return null;
        
        const note = {
            id: Date.now(),
            text: text.trim(),
            date: new Date().toLocaleString('fa-IR', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            }),
            timestamp: Date.now()
        };
        
        state.notes.unshift(note);
        saveNotes(state.notes);
        renderNotes();
        return note;
    }

    function deleteNote(id) {
        state.notes = state.notes.filter(n => n.id !== id);
        saveNotes(state.notes);
        renderNotes();
    }

    function searchNotes(query) {
        if (!query || !query.trim()) {
            return state.notes;
        }
        return state.notes.filter(note => 
            StringUtils.searchInText(note.text, query)
        );
    }

    // ==========================================
    // Speech Recognition
    // ==========================================
    let recognition = null;
    let finalTranscript = '';
    let isListening = false;

    function initSpeech() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            showModal('مرورگر شما از تشخیص گفتار پشتیبانی نمی‌کند. لطفاً از گوگل کروم استفاده کنید.', 'error');
            return false;
        }

        recognition = new SpeechRecognition();
        recognition.lang = 'fa-IR';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = function(event) {
            let interim = '';
            let final = '';

            for (let i = event.resultIndex; i < event.results.length; i++) {
                const transcript = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    final += transcript;
                } else {
                    interim += transcript;
                }
            }

            if (final) {
                finalTranscript += final + ' ';
            }

            const fullText = finalTranscript + interim;
            updateRecognizedText(fullText);
        };

        recognition.onerror = function(event) {
            console.error('Speech error:', event.error);
            if (event.error === 'not-allowed') {
                showModal('دسترسی به میکروفون مجاز نیست. لطفاً اجازه دسترسی را بدهید.', 'error');
            }
            stopRecording();
        };

        recognition.onend = function() {
            isListening = false;
            state.isRecording = false;
            updateUI();
        };

        return true;
    }

    function startSpeech() {
        if (!recognition || isListening) return;
        finalTranscript = '';
        isListening = true;
        state.isRecording = true;
        recognition.start();
        updateUI();
        elements.recognizedText.textContent = 'در حال گوش دادن...';
        elements.recognizedText.classList.remove('has-text');
    }

    function stopSpeech() {
        if (recognition && isListening) {
            recognition.stop();
            isListening = false;
            state.isRecording = false;
            updateUI();
        }
    }

    // ==========================================
    // Audio Recorder
    // ==========================================
    let mediaRecorder = null;
    let audioChunks = [];
    let audioStream = null;

    async function startAudioRecording() {
        try {
            audioStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });

            mediaRecorder = new MediaRecorder(audioStream);
            audioChunks = [];

            mediaRecorder.ondataavailable = function(e) {
                if (e.data.size > 0) {
                    audioChunks.push(e.data);
                }
            };

            mediaRecorder.onstop = function() {
                const blob = new Blob(audioChunks, { type: 'audio/webm' });
                const url = URL.createObjectURL(blob);
                
                if (state.audioUrl) {
                    URL.revokeObjectURL(state.audioUrl);
                }
                
                state.audioUrl = url;
                state.audioBlob = blob;
                state.hasAudio = true;
                
                elements.downloadBtn.style.display = 'block';
                
                if (audioStream) {
                    audioStream.getTracks().forEach(track => track.stop());
                    audioStream = null;
                }
            };

            mediaRecorder.start(1000);
            return true;

        } catch (error) {
            console.error('Microphone error:', error);
            showModal('برای ضبط صدا به دسترسی میکروفون نیاز داریم.', 'error');
            return false;
        }
    }

    function stopAudioRecording() {
        if (mediaRecorder && mediaRecorder.state === 'recording') {
            mediaRecorder.stop();
        }
    }

    function downloadAudio() {
        if (state.audioUrl && state.audioBlob) {
            const link = document.createElement('a');
            link.href = state.audioUrl;
            link.download = `voice-note-${Date.now()}.webm`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } else {
            showModal('فایل صوتی موجود نیست!', 'error');
        }
    }

    // ==========================================
    // UI Updates
    // ==========================================
    function updateUI() {
        elements.startBtn.disabled = state.isRecording;
        elements.stopBtn.disabled = !state.isRecording;
        
        const hasText = state.currentText && state.currentText.trim();
        elements.saveBtn.disabled = !hasText;
        
        if (state.isRecording) {
            elements.statusText.textContent = '🎤 در حال ضبط... (صحبت کنید)';
            elements.statusBox.className = 'status-box recording';
        } else {
            elements.statusText.textContent = '⏸️ آماده برای ضبط';
            elements.statusBox.className = 'status-box';
        }
    }

    function updateRecognizedText(text) {
        state.currentText = text;
        const el = elements.recognizedText;
        el.textContent = text || 'در حال گوش دادن...';
        el.classList.toggle('has-text', text && text.trim());
        updateUI();
    }

    function renderNotes(notesToRender) {
        const notes = notesToRender || state.notes;
        const container = elements.notesContainer;
        
        if (!notes || notes.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span>📭</span>
                    <p>هنوز یادداشتی ذخیره نشده است</p>
                </div>
            `;
            return;
        }

        container.innerHTML = notes.map(note => `
            <div class="note-item" data-id="${note.id}">
                <div class="note-content">
                    <div class="note-text">${escapeHtml(note.text)}</div>
                    <div class="note-date">📅 ${note.date}</div>
                </div>
                <div class="note-actions">
                    <button class="btn-delete" data-id="${note.id}">🗑️ حذف</button>
                </div>
            </div>
        `).join('');

        container.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', function() {
                const id = parseInt(this.dataset.id);
                handleDelete(id);
            });
        });
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // ==========================================
    // Modal
    // ==========================================
    let modalResolve = null;

    function showModal(message, type = 'info', showCancel = false) {
        return new Promise((resolve) => {
            modalResolve = resolve;
            
            const icons = {
                success: '✅',
                error: '❌',
                warning: '⚠️',
                info: 'ℹ️',
                confirm: '❓'
            };
            
            elements.modalIcon.textContent = icons[type] || icons.info;
            elements.modalMessage.textContent = message;
            elements.modalOverlay.style.display = 'flex';
            
            if (type === 'confirm' || showCancel) {
                elements.modalCancel.style.display = 'block';
                elements.modalConfirm.textContent = 'بله';
                elements.modalCancel.textContent = 'خیر';
            } else {
                elements.modalCancel.style.display = 'none';
                elements.modalConfirm.textContent = 'تأیید';
            }
        });
    }

    function closeModal(result) {
        elements.modalOverlay.style.display = 'none';
        if (modalResolve) {
            modalResolve(result);
            modalResolve = null;
        }
    }

    // ==========================================
    // Theme
    // ==========================================
    function loadTheme() {
        const theme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', theme);
        elements.themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
    }

    function toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('theme', next);
        elements.themeToggle.textContent = next === 'dark' ? '☀️' : '🌙';
    }

    // ==========================================
    // Main Functions
    // ==========================================
    async function startRecording() {
        const audioStarted = await startAudioRecording();
        if (!audioStarted) return;
        
        if (!recognition) {
            const init = initSpeech();
            if (!init) return;
        }
        
        startSpeech();
        elements.recognizedText.textContent = 'در حال گوش دادن...';
        elements.recognizedText.classList.remove('has-text');
        state.currentText = '';
        updateUI();
    }

    function stopRecording() {
        stopSpeech();
        stopAudioRecording();
        
        if (state.currentText && state.currentText.trim()) {
            // Keep the text
        } else {
            elements.recognizedText.textContent = '⚠️ هیچ متنی تشخیص داده نشد';
        }
        updateUI();
    }

    function saveNote() {
        const text = state.currentText;
        if (!text || !text.trim()) {
            showModal('متنی برای ذخیره وجود ندارد!', 'error');
            return;
        }

        const note = addNote(text);
        if (note) {
            showModal('✅ یادداشت با موفقیت ذخیره شد!', 'success');
            elements.recognizedText.textContent = 'متن شما اینجا ظاهر می‌شود...';
            elements.recognizedText.classList.remove('has-text');
            state.currentText = '';
            finalTranscript = '';
            updateUI();
        }
    }

    function handleSearch(query) {
        const results = searchNotes(query);
        renderNotes(results);
    }

    async function handleDelete(id) {
        const confirmed = await showModal('آیا از حذف این یادداشت مطمئن هستید؟', 'confirm', true);
        if (confirmed) {
            deleteNote(id);
            showModal('یادداشت حذف شد!', 'success');
        }
    }

    // ==========================================
    // Event Listeners
    // ==========================================
    function init() {
        // Load data
        state.notes = loadNotes();
        renderNotes();
        loadTheme();
        updateUI();
        elements.downloadBtn.style.display = 'none';

        // Speech init
        initSpeech();

        // Button events
        elements.startBtn.addEventListener('click', startRecording);
        elements.stopBtn.addEventListener('click', stopRecording);
        elements.saveBtn.addEventListener('click', saveNote);
        elements.downloadBtn.addEventListener('click', downloadAudio);
        elements.themeToggle.addEventListener('click', toggleTheme);

        // Search
        elements.searchInput.addEventListener('input', function() {
            handleSearch(this.value);
        });

        // Modal events
        elements.modalConfirm.addEventListener('click', function() {
            closeModal(true);
        });

        elements.modalCancel.addEventListener('click', function() {
            closeModal(false);
        });

        elements.modalOverlay.addEventListener('click', function(e) {
            if (e.target === this) {
                closeModal(false);
            }
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', function(e) {
            if (e.ctrlKey && e.key === 'Enter') {
                e.preventDefault();
                if (!elements.saveBtn.disabled) {
                    saveNote();
                }
            }
            
            if (e.key === ' ' && !['BUTTON', 'INPUT'].includes(e.target.tagName)) {
                e.preventDefault();
                if (state.isRecording) {
                    stopRecording();
                } else {
                    startRecording();
                }
            }
        });

        console.log('🎙️ Voice Note Recorder ready!');
        console.log('💡 Tips:');
        console.log('  - Press Space to start/stop');
        console.log('  - Press Ctrl+Enter to save');
        console.log('  - Works best in Google Chrome');
    }

    // ==========================================
    // Start App
    // ==========================================
    document.addEventListener('DOMContentLoaded', init);

})();