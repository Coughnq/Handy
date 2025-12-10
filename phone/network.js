/**
 * Network Module for Phone App
 * Handles WebRTC (PeerJS) and Socket.io connections
 */

class NetworkManager {
    constructor(serverUrl = null) {
        // Auto-detect server URL
        this.serverUrl = serverUrl || this.detectServerUrl();
        this.socket = null;
        this.peer = null;
        this.dataConnection = null;
        this.roomCode = null;
        this.peerId = null;
        
        this.isConnected = false;
        this.useFallback = false;
        
        // Latency tracking
        this.latency = 0;
        this.latencyHistory = [];
        this.lastPingTime = 0;
        
        // Data compression
        this.lastSentData = null;
        this.frameSkipCount = 0;
        
        // Callbacks
        this.callbacks = {
            onRoomCreated: null,
            onLaptopConnected: null,
            onLaptopDisconnected: null,
            onError: null,
            onLatencyUpdate: null,
            onConnectionStateChange: null
        };
    }
    
    detectServerUrl() {
        // If running from the server, use same host
        const host = window.location.hostname;
        const port = window.location.port || (window.location.protocol === 'https:' ? 443 : 80);
        
        if (host === 'localhost' || host === '127.0.0.1') {
            return `http://${host}:3000`;
        }
        
        // Use current origin
        return window.location.origin;
    }
    
    async initialize() {
        try {
            // Connect to Socket.io server
            this.socket = io(this.serverUrl, {
                transports: ['websocket', 'polling'],
                reconnection: true,
                reconnectionDelay: 1000,
                reconnectionAttempts: 5
            });
            
            this.setupSocketListeners();
            
            // Initialize PeerJS
            await this.initializePeer();
            
            return true;
        } catch (error) {
            console.error('Network initialization failed:', error);
            if (this.callbacks.onError) {
                this.callbacks.onError('initialization', error.message);
            }
            throw error;
        }
    }
    
    async initializePeer() {
        return new Promise((resolve, reject) => {
            // Extract host and port from server URL
            const url = new URL(this.serverUrl);
            
            this.peer = new Peer({
                host: url.hostname,
                port: url.port || (url.protocol === 'https:' ? 443 : 80),
                path: '/peerjs',
                secure: url.protocol === 'https:',
                debug: 1
            });
            
            this.peer.on('open', (id) => {
                this.peerId = id;
                console.log('Peer connected with ID:', id);
                resolve();
            });
            
            this.peer.on('connection', (conn) => {
                console.log('Incoming peer connection');
                this.handlePeerConnection(conn);
            });
            
            this.peer.on('error', (error) => {
                console.error('Peer error:', error);
                
                // Fall back to Socket.io if WebRTC fails
                if (error.type === 'network' || error.type === 'server-error') {
                    console.log('Falling back to Socket.io');
                    this.useFallback = true;
                }
                
                if (this.callbacks.onError) {
                    this.callbacks.onError('peer', error.message);
                }
            });
            
            this.peer.on('disconnected', () => {
                console.log('Peer disconnected, attempting reconnect...');
                this.peer.reconnect();
            });
            
            // Timeout for peer connection
            setTimeout(() => {
                if (!this.peerId) {
                    console.log('Peer connection timeout, using Socket.io fallback');
                    this.useFallback = true;
                    resolve();
                }
            }, 5000);
        });
    }
    
    setupSocketListeners() {
        this.socket.on('connect', () => {
            console.log('Socket connected');
            this.updateConnectionState();
        });
        
        this.socket.on('disconnect', () => {
            console.log('Socket disconnected');
            this.isConnected = false;
            this.updateConnectionState();
        });
        
        this.socket.on('laptop-connected', (data) => {
            console.log('Laptop connected:', data);
            this.isConnected = true;
            this.updateConnectionState();
            
            if (this.callbacks.onLaptopConnected) {
                this.callbacks.onLaptopConnected(data);
            }
            
            // Start latency measurement
            this.startLatencyMeasurement();
        });
        
        this.socket.on('laptop-disconnected', () => {
            console.log('Laptop disconnected');
            this.isConnected = false;
            this.dataConnection = null;
            this.updateConnectionState();
            
            if (this.callbacks.onLaptopDisconnected) {
                this.callbacks.onLaptopDisconnected();
            }
        });
        
        this.socket.on('signal', (data) => {
            // Handle WebRTC signaling
            if (this.peer && data.signal) {
                // This is handled by PeerJS internally
            }
        });
        
        this.socket.on('error', (error) => {
            console.error('Socket error:', error);
            if (this.callbacks.onError) {
                this.callbacks.onError('socket', error);
            }
        });
    }
    
    handlePeerConnection(conn) {
        this.dataConnection = conn;
        
        conn.on('open', () => {
            console.log('Data channel opened');
            this.isConnected = true;
            this.useFallback = false;
            this.updateConnectionState();
        });
        
        conn.on('close', () => {
            console.log('Data channel closed');
            this.dataConnection = null;
            // Don't set isConnected to false, might still have socket
        });
        
        conn.on('error', (error) => {
            console.error('Data channel error:', error);
            this.useFallback = true;
        });
    }
    
    async createRoom() {
        return new Promise((resolve, reject) => {
            this.socket.emit('create-room', (response) => {
                if (response.success) {
                    this.roomCode = response.roomCode;
                    console.log('Room created:', this.roomCode);
                    
                    if (this.callbacks.onRoomCreated) {
                        this.callbacks.onRoomCreated(this.roomCode, this.peerId);
                    }
                    
                    resolve({
                        roomCode: this.roomCode,
                        peerId: this.peerId,
                        serverUrl: this.serverUrl
                    });
                } else {
                    reject(new Error(response.error || 'Failed to create room'));
                }
            });
        });
    }
    
    sendHandData(handData) {
        if (!this.isConnected) return;
        
        // Check if data has changed significantly (skip identical frames)
        if (this.shouldSkipFrame(handData)) {
            return;
        }
        
        // Compress data
        const compressedData = this.compressData(handData);
        
        // Send via WebRTC if available, otherwise fall back to Socket.io
        if (this.dataConnection && this.dataConnection.open && !this.useFallback) {
            try {
                this.dataConnection.send(compressedData);
            } catch (error) {
                console.warn('WebRTC send failed, using fallback');
                this.useFallback = true;
                this.socket.emit('hand-data', compressedData);
            }
        } else {
            this.socket.emit('hand-data', compressedData);
        }
        
        this.lastSentData = handData;
    }
    
    shouldSkipFrame(handData) {
        if (!this.lastSentData) return false;
        if (handData.hands.length !== this.lastSentData.hands.length) return false;
        
        // Check if hands have moved significantly
        const MOVEMENT_THRESHOLD = 0.005;
        
        for (let i = 0; i < handData.hands.length; i++) {
            const currentHand = handData.hands[i];
            const lastHand = this.lastSentData.hands[i];
            
            if (!lastHand) return false;
            
            // Compare palm centers
            const palmCurrent = currentHand.gesture?.data?.palmCenter;
            const palmLast = lastHand.gesture?.data?.palmCenter;
            
            if (palmCurrent && palmLast) {
                const dx = Math.abs(palmCurrent.x - palmLast.x);
                const dy = Math.abs(palmCurrent.y - palmLast.y);
                const dz = Math.abs(palmCurrent.z - palmLast.z);
                
                if (dx > MOVEMENT_THRESHOLD || dy > MOVEMENT_THRESHOLD || dz > MOVEMENT_THRESHOLD) {
                    return false;
                }
            } else {
                return false;
            }
            
            // Check gesture changes
            if (currentHand.gesture?.type !== lastHand.gesture?.type) {
                return false;
            }
        }
        
        // Skip this frame if no significant change
        this.frameSkipCount++;
        
        // But don't skip too many frames in a row
        if (this.frameSkipCount > 5) {
            this.frameSkipCount = 0;
            return false;
        }
        
        return true;
    }
    
    compressData(handData) {
        // Create compact representation
        return {
            t: Math.round(handData.timestamp),
            h: handData.hands.map(hand => ({
                s: hand.handedness === 'Right' ? 'R' : 'L',
                c: Math.round(hand.confidence * 100) / 100,
                l: hand.landmarks,
                g: {
                    t: hand.gesture.type,
                    c: Math.round(hand.gesture.confidence * 100) / 100,
                    d: hand.gesture.data
                }
            }))
        };
    }
    
    startLatencyMeasurement() {
        // Measure latency every 2 seconds
        setInterval(() => {
            if (this.isConnected) {
                this.measureLatency();
            }
        }, 2000);
    }
    
    measureLatency() {
        const start = performance.now();
        
        this.socket.emit('ping', start, (timestamp) => {
            const latency = (performance.now() - timestamp) / 2;
            this.latencyHistory.push(latency);
            
            if (this.latencyHistory.length > 10) {
                this.latencyHistory.shift();
            }
            
            // Average latency
            this.latency = Math.round(
                this.latencyHistory.reduce((a, b) => a + b, 0) / this.latencyHistory.length
            );
            
            if (this.callbacks.onLatencyUpdate) {
                this.callbacks.onLatencyUpdate(this.latency);
            }
        });
    }
    
    updateConnectionState() {
        if (this.callbacks.onConnectionStateChange) {
            this.callbacks.onConnectionStateChange({
                isConnected: this.isConnected,
                useFallback: this.useFallback,
                latency: this.latency,
                roomCode: this.roomCode,
                peerId: this.peerId
            });
        }
    }
    
    getConnectionQuality() {
        if (!this.isConnected) return 'disconnected';
        if (this.latency < 50) return 'excellent';
        if (this.latency < 100) return 'good';
        if (this.latency < 200) return 'fair';
        return 'poor';
    }
    
    disconnect() {
        if (this.dataConnection) {
            this.dataConnection.close();
            this.dataConnection = null;
        }
        
        if (this.peer) {
            this.peer.destroy();
            this.peer = null;
        }
        
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        
        this.isConnected = false;
        this.roomCode = null;
        this.peerId = null;
    }
    
    on(event, callback) {
        if (this.callbacks.hasOwnProperty(event)) {
            this.callbacks[event] = callback;
        }
    }
    
    getConnectionInfo() {
        return {
            roomCode: this.roomCode,
            peerId: this.peerId,
            serverUrl: this.serverUrl,
            isConnected: this.isConnected,
            useFallback: this.useFallback,
            latency: this.latency,
            quality: this.getConnectionQuality()
        };
    }
}

// Export for use in other modules
window.NetworkManager = NetworkManager;
