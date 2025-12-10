/**
 * Phone App Main Controller
 * Orchestrates hand tracking and network communication
 */

class PhoneApp {
    constructor() {
        this.handTracker = null;
        this.network = null;
        
        // DOM Elements
        this.screens = {
            connection: document.getElementById('connection-screen'),
            permission: document.getElementById('permission-screen'),
            capture: document.getElementById('capture-screen')
        };
        
        this.elements = {
            startBtn: document.getElementById('start-btn'),
            permissionBtn: document.getElementById('permission-btn'),
            retryPermissionBtn: document.getElementById('retry-permission-btn'),
            connectingStatus: document.getElementById('connecting-status'),
            roomInfo: document.getElementById('room-info'),
            roomCode: document.getElementById('room-code'),
            qrCode: document.getElementById('qr-code'),
            connectionStatus: document.getElementById('connection-status'),
            video: document.getElementById('video'),
            overlay: document.getElementById('overlay'),
            fpsStat: document.getElementById('fps-stat').querySelector('.value'),
            latencyStat: document.getElementById('latency-stat').querySelector('.value'),
            qualityStat: document.getElementById('quality-stat').querySelector('.value'),
            gestureDisplay: document.getElementById('gesture-display'),
            toggleSkeleton: document.getElementById('toggle-skeleton'),
            settingsBtn: document.getElementById('settings-btn'),
            disconnectBtn: document.getElementById('disconnect-btn'),
            settingsModal: document.getElementById('settings-modal'),
            closeSettings: document.getElementById('close-settings'),
            settingSkeleton: document.getElementById('setting-skeleton'),
            settingConfidence: document.getElementById('setting-confidence'),
            settingSmoothing: document.getElementById('setting-smoothing'),
            confidenceValue: document.getElementById('confidence-value'),
            smoothingValue: document.getElementById('smoothing-value'),
            settingsRoomCode: document.getElementById('settings-room-code'),
            settingsPeerId: document.getElementById('settings-peer-id'),
            permissionError: document.getElementById('permission-error')
        };
        
        this.overlayCtx = this.elements.overlay.getContext('2d');
        this.showSkeleton = true;
        
        this.setupEventListeners();
    }
    
    setupEventListeners() {
        // Start button
        this.elements.startBtn.addEventListener('click', () => this.start());
        
        // Permission buttons
        this.elements.permissionBtn.addEventListener('click', () => this.requestCameraPermission());
        this.elements.retryPermissionBtn.addEventListener('click', () => this.requestCameraPermission());
        
        // Control buttons
        this.elements.toggleSkeleton.addEventListener('click', () => this.toggleSkeletonOverlay());
        this.elements.settingsBtn.addEventListener('click', () => this.showSettings());
        this.elements.disconnectBtn.addEventListener('click', () => this.disconnect());
        this.elements.closeSettings.addEventListener('click', () => this.hideSettings());
        
        // Settings inputs
        this.elements.settingSkeleton.addEventListener('change', (e) => {
            this.showSkeleton = e.target.checked;
            this.elements.toggleSkeleton.classList.toggle('active', this.showSkeleton);
        });
        
        this.elements.settingConfidence.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.elements.confidenceValue.textContent = value;
            if (this.handTracker) {
                this.handTracker.setOption('minDetectionConfidence', value);
                this.handTracker.setOption('minTrackingConfidence', value);
            }
        });
        
        this.elements.settingSmoothing.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            this.elements.smoothingValue.textContent = value;
            if (this.handTracker) {
                this.handTracker.setOption('smoothingFrames', value);
            }
        });
        
        // Close settings on backdrop click
        this.elements.settingsModal.addEventListener('click', (e) => {
            if (e.target === this.elements.settingsModal) {
                this.hideSettings();
            }
        });
    }
    
    showScreen(screenName) {
        Object.values(this.screens).forEach(screen => screen.classList.remove('active'));
        if (this.screens[screenName]) {
            this.screens[screenName].classList.add('active');
        }
    }
    
    async start() {
        // Show connecting status
        this.elements.startBtn.classList.add('hidden');
        this.elements.connectingStatus.classList.remove('hidden');
        
        try {
            // Initialize network
            this.network = new NetworkManager();
            
            this.network.on('onLaptopConnected', () => {
                this.elements.connectionStatus.classList.add('connected');
                this.elements.connectionStatus.querySelector('.text').textContent = 'Connected!';
                
                // Short delay then switch to capture
                setTimeout(() => {
                    this.showScreen('permission');
                }, 500);
            });
            
            this.network.on('onLaptopDisconnected', () => {
                // Return to connection screen
                this.showScreen('connection');
                this.elements.connectionStatus.classList.remove('connected');
                this.elements.connectionStatus.querySelector('.text').textContent = 'Laptop disconnected';
            });
            
            this.network.on('onLatencyUpdate', (latency) => {
                this.elements.latencyStat.textContent = latency;
            });
            
            this.network.on('onError', (type, error) => {
                console.error(`Network error (${type}):`, error);
            });
            
            await this.network.initialize();
            const roomInfo = await this.network.createRoom();
            
            // Show room info
            this.elements.connectingStatus.classList.add('hidden');
            this.elements.roomInfo.classList.remove('hidden');
            this.elements.roomCode.textContent = roomInfo.roomCode;
            
            // Generate QR code
            const qrData = JSON.stringify({
                roomCode: roomInfo.roomCode,
                peerId: roomInfo.peerId,
                serverUrl: roomInfo.serverUrl
            });
            
            QRCode.toCanvas(this.elements.qrCode, qrData, {
                width: 180,
                margin: 0,
                color: {
                    dark: '#1a1a2e',
                    light: '#ffffff'
                }
            });
            
            // Update settings display
            this.elements.settingsRoomCode.textContent = roomInfo.roomCode;
            this.elements.settingsPeerId.textContent = roomInfo.peerId || 'N/A';
            
        } catch (error) {
            console.error('Failed to start:', error);
            this.elements.connectingStatus.innerHTML = `<p class="error">Failed to connect: ${error.message}</p>`;
            this.elements.startBtn.classList.remove('hidden');
            this.elements.startBtn.textContent = 'Retry';
        }
    }
    
    async requestCameraPermission() {
        this.elements.permissionError.classList.add('hidden');
        
        try {
            // Check for camera permission
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user' }
            });
            
            // Permission granted, stop the test stream
            stream.getTracks().forEach(track => track.stop());
            
            // Start hand tracking
            await this.startHandTracking();
            
        } catch (error) {
            console.error('Camera permission denied:', error);
            this.elements.permissionError.classList.remove('hidden');
        }
    }
    
    async startHandTracking() {
        try {
            // Initialize hand tracker
            this.handTracker = new HandTracker({
                smoothingFrames: parseInt(this.elements.settingSmoothing.value)
            });
            
            await this.handTracker.initialize();
            
            // Set up overlay canvas size
            this.resizeOverlay();
            window.addEventListener('resize', () => this.resizeOverlay());
            
            // Handle hand tracking results
            this.handTracker.on('onResults', (handData, rawResults) => {
                // Send to laptop
                this.network.sendHandData(handData);
                
                // Draw overlay
                this.drawOverlay(rawResults);
                
                // Update gesture display
                this.updateGestureDisplay(handData);
            });
            
            this.handTracker.on('onFPS', (fps) => {
                this.elements.fpsStat.textContent = fps;
            });
            
            this.handTracker.on('onGesture', (side, gesture, prevGesture) => {
                // Gesture changed - could add haptic feedback here
                console.log(`Gesture change (${side}): ${prevGesture} → ${gesture.type}`);
            });
            
            // Start camera
            await this.handTracker.startCamera(this.elements.video);
            
            // Switch to capture screen
            this.showScreen('capture');
            
        } catch (error) {
            console.error('Failed to start hand tracking:', error);
            alert('Failed to start hand tracking: ' + error.message);
        }
    }
    
    resizeOverlay() {
        const video = this.elements.video;
        const overlay = this.elements.overlay;
        
        overlay.width = video.videoWidth || video.clientWidth;
        overlay.height = video.videoHeight || video.clientHeight;
    }
    
    drawOverlay(results) {
        const ctx = this.overlayCtx;
        const canvas = this.elements.overlay;
        
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        if (!this.showSkeleton || !results.multiHandLandmarks) {
            return;
        }
        
        // Draw each hand
        for (let i = 0; i < results.multiHandLandmarks.length; i++) {
            const landmarks = results.multiHandLandmarks[i];
            const handedness = results.multiHandedness[i];
            
            // Color based on handedness
            const color = handedness.label === 'Right' ? '#667eea' : '#764ba2';
            
            // Draw connections
            const connections = [
                [0, 1], [1, 2], [2, 3], [3, 4],           // Thumb
                [0, 5], [5, 6], [6, 7], [7, 8],           // Index
                [0, 9], [9, 10], [10, 11], [11, 12],      // Middle
                [0, 13], [13, 14], [14, 15], [15, 16],    // Ring
                [0, 17], [17, 18], [18, 19], [19, 20],    // Pinky
                [5, 9], [9, 13], [13, 17]                 // Palm
            ];
            
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            
            for (const [start, end] of connections) {
                const startPoint = landmarks[start];
                const endPoint = landmarks[end];
                
                ctx.beginPath();
                ctx.moveTo(startPoint.x * canvas.width, startPoint.y * canvas.height);
                ctx.lineTo(endPoint.x * canvas.width, endPoint.y * canvas.height);
                ctx.stroke();
            }
            
            // Draw landmarks
            for (let j = 0; j < landmarks.length; j++) {
                const landmark = landmarks[j];
                const x = landmark.x * canvas.width;
                const y = landmark.y * canvas.height;
                
                // Larger circles for fingertips
                const isFingertip = [4, 8, 12, 16, 20].includes(j);
                const radius = isFingertip ? 8 : 5;
                
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, 2 * Math.PI);
                ctx.fillStyle = isFingertip ? '#ffffff' : color;
                ctx.fill();
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        }
    }
    
    updateGestureDisplay(handData) {
        if (handData.hands.length === 0) {
            this.elements.gestureDisplay.innerHTML = `
                <span class="gesture-icon">👀</span>
                <span class="gesture-name">No hand detected</span>
            `;
            return;
        }
        
        // Show dominant hand gesture
        const hand = handData.hands[0];
        const gesture = hand.gesture;
        
        const gestureIcons = {
            'pinch': '🤏',
            'grab': '✊',
            'push': '🖐️',
            'point': '👆',
            'open': '✋',
            'none': '❓'
        };
        
        const gestureNames = {
            'pinch': 'Pinch',
            'grab': 'Grab',
            'push': 'Push',
            'point': 'Point',
            'open': 'Open Hand',
            'none': 'Unknown'
        };
        
        this.elements.gestureDisplay.innerHTML = `
            <span class="gesture-icon">${gestureIcons[gesture.type] || '❓'}</span>
            <span class="gesture-name">${gestureNames[gesture.type] || gesture.type}</span>
        `;
        
        // Update quality indicator
        const confidence = hand.confidence;
        const qualityDot = this.elements.qualityStat;
        qualityDot.className = 'value dot';
        
        if (confidence > 0.8) {
            qualityDot.classList.add('green');
        } else if (confidence > 0.5) {
            qualityDot.classList.add('yellow');
        } else {
            qualityDot.classList.add('red');
        }
    }
    
    toggleSkeletonOverlay() {
        this.showSkeleton = !this.showSkeleton;
        this.elements.toggleSkeleton.classList.toggle('active', this.showSkeleton);
        this.elements.settingSkeleton.checked = this.showSkeleton;
        
        if (!this.showSkeleton) {
            this.overlayCtx.clearRect(0, 0, this.elements.overlay.width, this.elements.overlay.height);
        }
    }
    
    showSettings() {
        this.elements.settingsModal.classList.remove('hidden');
    }
    
    hideSettings() {
        this.elements.settingsModal.classList.add('hidden');
    }
    
    disconnect() {
        if (confirm('Disconnect from the laptop?')) {
            if (this.handTracker) {
                this.handTracker.stop();
                this.handTracker = null;
            }
            
            if (this.network) {
                this.network.disconnect();
                this.network = null;
            }
            
            // Return to connection screen
            this.elements.startBtn.classList.remove('hidden');
            this.elements.startBtn.textContent = 'Start Camera';
            this.elements.connectingStatus.classList.add('hidden');
            this.elements.roomInfo.classList.add('hidden');
            this.elements.connectionStatus.classList.remove('connected');
            this.elements.connectionStatus.querySelector('.text').textContent = 'Waiting for laptop...';
            
            this.showScreen('connection');
        }
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.phoneApp = new PhoneApp();
});
