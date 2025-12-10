/**
 * UI Manager Module
 * Handles all UI interactions and HUD updates
 */

export class UIManager {
    constructor(app) {
        this.app = app;
        
        // Screens
        this.connectionScreen = document.getElementById('connection-screen');
        this.appScreen = document.getElementById('app-screen');
        
        // Connection elements
        this.roomCodeInput = document.getElementById('room-code-input');
        this.connectBtn = document.getElementById('connect-btn');
        this.connectionStatus = document.getElementById('connection-status');
        this.connectionError = document.getElementById('connection-error');
        
        // HUD elements
        this.hudFPS = document.getElementById('hud-fps');
        this.hudLatency = document.getElementById('hud-latency');
        this.hudObjects = document.getElementById('hud-objects');
        this.connectionIndicator = document.getElementById('connection-indicator');
        this.gestureIndicator = document.getElementById('gesture-indicator');
        
        // Spawn menu
        this.spawnMenu = document.getElementById('spawn-menu');
        
        // Controls panel
        this.controlsPanel = document.getElementById('controls-panel');
        this.toggleControlsBtn = document.getElementById('toggle-controls');
        this.controlsContent = this.controlsPanel.querySelector('.controls-content');
        
        // Sliders
        this.gravitySlider = document.getElementById('gravity-slider');
        this.gravityValue = document.getElementById('gravity-value');
        this.timescaleSlider = document.getElementById('timescale-slider');
        this.timescaleValue = document.getElementById('timescale-value');
        this.throwSlider = document.getElementById('throw-slider');
        this.throwValue = document.getElementById('throw-value');
        
        // Other controls
        this.handVizSelect = document.getElementById('hand-viz-select');
        this.shadowsCheckbox = document.getElementById('shadows-checkbox');
        this.gridCheckbox = document.getElementById('grid-checkbox');
        this.saveBtn = document.getElementById('save-btn');
        this.loadBtn = document.getElementById('load-btn');
        this.disconnectBtn = document.getElementById('disconnect-btn');
        
        // Instructions overlay
        this.instructionsOverlay = document.getElementById('instructions-overlay');
        this.dismissInstructions = document.getElementById('dismiss-instructions');
        
        // Save/Load modal
        this.saveLoadModal = document.getElementById('save-load-modal');
        this.modalTitle = document.getElementById('modal-title');
        this.saveSection = document.getElementById('save-section');
        this.loadSection = document.getElementById('load-section');
        this.saveName = document.getElementById('save-name');
        this.confirmSave = document.getElementById('confirm-save');
        this.saveSlots = document.getElementById('save-slots');
        this.importBtn = document.getElementById('import-btn');
        this.importFile = document.getElementById('import-file');
        this.closeModal = document.getElementById('close-modal');
        
        // State
        this.isControlsOpen = false;
    }
    
    initialize() {
        this.setupConnectionEvents();
        this.setupSpawnMenuEvents();
        this.setupControlsEvents();
        this.setupModalEvents();
        this.setupInstructionsEvents();
    }
    
    setupConnectionEvents() {
        // Auto-uppercase room code
        this.roomCodeInput.addEventListener('input', (e) => {
            e.target.value = e.target.value.toUpperCase();
        });
        
        // Connect button
        this.connectBtn.addEventListener('click', () => this.handleConnect());
        
        // Enter key to connect
        this.roomCodeInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.handleConnect();
            }
        });
    }
    
    async handleConnect() {
        const roomCode = this.roomCodeInput.value.trim();
        
        if (roomCode.length !== 6) {
            this.showConnectionError('Please enter a 6-digit room code');
            return;
        }
        
        // Show connecting status
        this.connectionError.classList.add('hidden');
        this.connectionStatus.classList.remove('hidden');
        this.connectBtn.disabled = true;
        
        try {
            await this.app.connect(roomCode);
        } catch (error) {
            this.connectionStatus.classList.add('hidden');
            this.showConnectionError(error.message || 'Connection failed');
            this.connectBtn.disabled = false;
        }
    }
    
    showConnectionError(message) {
        this.connectionError.querySelector('span').textContent = message;
        this.connectionError.classList.remove('hidden');
    }
    
    setupSpawnMenuEvents() {
        const spawnBtns = this.spawnMenu.querySelectorAll('.spawn-btn');
        
        spawnBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.dataset.type;
                
                switch (type) {
                    case 'clear':
                        if (confirm('Clear all objects?')) {
                            this.app.clearObjects();
                        }
                        break;
                    case 'stack':
                        this.app.spawnStack();
                        break;
                    default:
                        this.app.spawnObject(type, {
                            position: { x: Math.random() * 0.5 - 0.25, y: 2, z: Math.random() * 0.5 - 0.25 }
                        });
                }
            });
        });
    }
    
    setupControlsEvents() {
        // Toggle controls panel
        this.toggleControlsBtn.addEventListener('click', () => {
            this.isControlsOpen = !this.isControlsOpen;
            this.controlsContent.classList.toggle('hidden', !this.isControlsOpen);
        });
        
        // Gravity slider
        this.gravitySlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.gravityValue.textContent = value.toFixed(2);
            this.app.updateSetting('gravity', value);
        });
        
        // Timescale slider
        this.timescaleSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.timescaleValue.textContent = value.toFixed(1);
            this.app.updateSetting('timeScale', value);
        });
        
        // Throw power slider
        this.throwSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.throwValue.textContent = value.toFixed(1);
            this.app.updateSetting('throwPower', value);
        });
        
        // Hand visualization
        this.handVizSelect.addEventListener('change', (e) => {
            this.app.updateSetting('handVisualization', e.target.value);
        });
        
        // Shadows
        this.shadowsCheckbox.addEventListener('change', (e) => {
            this.app.updateSetting('shadows', e.target.checked);
        });
        
        // Grid
        this.gridCheckbox.addEventListener('change', (e) => {
            this.app.updateSetting('showGrid', e.target.checked);
        });
        
        // Save/Load buttons
        this.saveBtn.addEventListener('click', () => this.showSaveModal());
        this.loadBtn.addEventListener('click', () => this.showLoadModal());
        
        // Disconnect
        this.disconnectBtn.addEventListener('click', () => {
            if (confirm('Disconnect from phone?')) {
                this.app.disconnect();
            }
        });
    }
    
    setupModalEvents() {
        // Close modal
        this.closeModal.addEventListener('click', () => this.hideModal());
        this.saveLoadModal.addEventListener('click', (e) => {
            if (e.target === this.saveLoadModal) {
                this.hideModal();
            }
        });
        
        // Confirm save
        this.confirmSave.addEventListener('click', () => {
            const name = this.saveName.value.trim() || `Scene ${Date.now()}`;
            this.app.saveScene(name);
            this.hideModal();
        });
        
        // Import
        this.importBtn.addEventListener('click', () => {
            this.importFile.click();
        });
        
        this.importFile.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    try {
                        const json = JSON.parse(event.target.result);
                        this.app.importScene(json);
                        this.hideModal();
                    } catch (error) {
                        alert('Invalid scene file');
                    }
                };
                reader.readAsText(file);
            }
        });
    }
    
    setupInstructionsEvents() {
        this.dismissInstructions.addEventListener('click', () => {
            this.instructionsOverlay.classList.add('hidden');
            localStorage.setItem('instructionsSeen', 'true');
        });
        
        // Show instructions on first visit
        if (!localStorage.getItem('instructionsSeen')) {
            this.instructionsOverlay.classList.remove('hidden');
        } else {
            this.instructionsOverlay.classList.add('hidden');
        }
    }
    
    showSaveModal() {
        this.modalTitle.textContent = 'Save Scene';
        this.saveSection.classList.remove('hidden');
        this.loadSection.classList.add('hidden');
        this.saveName.value = '';
        this.saveLoadModal.classList.remove('hidden');
    }
    
    showLoadModal() {
        this.modalTitle.textContent = 'Load Scene';
        this.saveSection.classList.add('hidden');
        this.loadSection.classList.remove('hidden');
        
        // Populate save slots
        this.saveSlots.innerHTML = '';
        const scenes = this.app.getSavedScenes();
        
        if (scenes.length === 0) {
            this.saveSlots.innerHTML = '<p style="color: var(--text-muted); text-align: center;">No saved scenes</p>';
        } else {
            for (const scene of scenes) {
                const slot = document.createElement('div');
                slot.className = 'save-slot';
                slot.innerHTML = `
                    <div>
                        <div class="name">${scene.name}</div>
                        <div class="date">${new Date(scene.timestamp).toLocaleString()}</div>
                    </div>
                    <div class="actions">
                        <button class="small-btn load-scene-btn">Load</button>
                        <button class="small-btn export-scene-btn">📤</button>
                        <button class="small-btn danger delete-scene-btn">🗑️</button>
                    </div>
                `;
                
                slot.querySelector('.load-scene-btn').addEventListener('click', () => {
                    this.app.loadScene(scene.name);
                    this.hideModal();
                });
                
                slot.querySelector('.export-scene-btn').addEventListener('click', () => {
                    const data = this.app.exportScene();
                    if (data) {
                        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${scene.name}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                    }
                });
                
                slot.querySelector('.delete-scene-btn').addEventListener('click', () => {
                    if (confirm(`Delete "${scene.name}"?`)) {
                        this.app.deleteScene(scene.name);
                        this.showLoadModal(); // Refresh list
                    }
                });
                
                this.saveSlots.appendChild(slot);
            }
        }
        
        this.saveLoadModal.classList.remove('hidden');
    }
    
    hideModal() {
        this.saveLoadModal.classList.add('hidden');
    }
    
    showConnectionScreen() {
        this.connectionScreen.classList.add('active');
        this.appScreen.classList.remove('active');
        this.connectionStatus.classList.add('hidden');
        this.connectionError.classList.add('hidden');
        this.connectBtn.disabled = false;
        this.roomCodeInput.value = '';
    }
    
    showAppScreen() {
        this.connectionScreen.classList.remove('active');
        this.appScreen.classList.add('active');
        
        // Show instructions if first time
        if (!localStorage.getItem('instructionsSeen')) {
            this.instructionsOverlay.classList.remove('hidden');
        }
    }
    
    updateFPS(fps) {
        this.hudFPS.textContent = fps;
    }
    
    updateLatency(latency) {
        this.hudLatency.textContent = latency;
    }
    
    updateObjectCount(count) {
        this.hudObjects.textContent = count;
    }
    
    setConnectionStatus(connected) {
        if (connected) {
            this.connectionIndicator.classList.remove('disconnected');
            this.connectionIndicator.querySelector('.text').textContent = 'Connected';
        } else {
            this.connectionIndicator.classList.add('disconnected');
            this.connectionIndicator.querySelector('.text').textContent = 'Disconnected';
        }
    }
    
    updateGestureDisplay(gestures) {
        // Find active gesture
        let activeGesture = null;
        
        for (const g of gestures) {
            if (g.state.isActive) {
                activeGesture = g;
                break;
            }
        }
        
        if (activeGesture) {
            const icons = {
                pinch: '🤏',
                grab: '✊',
                push: '🖐️',
                point: '👆'
            };
            
            const labels = {
                pinch: 'Pinch',
                grab: 'Grab',
                push: 'Push',
                point: 'Point'
            };
            
            const type = activeGesture.gesture.type;
            
            this.gestureIndicator.querySelector('.icon').textContent = icons[type] || '❓';
            this.gestureIndicator.querySelector('.label').textContent = labels[type] || type;
            this.gestureIndicator.classList.remove('hidden');
        } else {
            this.gestureIndicator.classList.add('hidden');
        }
    }
}
