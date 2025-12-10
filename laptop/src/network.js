/**
 * Network Module for Laptop App
 * Handles connection to phone via WebRTC/Socket.io
 */

import { io } from 'socket.io-client';
import Peer from 'peerjs';

export class NetworkManager {
    constructor(serverUrl = null) {
        this.serverUrl = serverUrl || this.detectServerUrl();
        this.socket = null;
        this.peer = null;
        this.dataConnection = null;
        this.roomCode = null;
        
        this.isConnected = false;
        this.latency = 0;
        this.latencyHistory = [];
        
        this.callbacks = {
            onHandData: null,
            onConnected: null,
            onDisconnected: null,
            onError: null,
            onLatencyUpdate: null
        };
    }
    
    detectServerUrl() {
        const host = window.location.hostname;
        const port = window.location.port || 3000;
        
        // Check if we're being served from the same server
        if (window.location.port === '3000') {
            return window.location.origin;
        }
        
        // Development mode - connect to default port
        return `http://${host}:3000`;
    }
    
    async initialize() {
        return new Promise((resolve, reject) => {
            try {
                // Connect to Socket.io server
                this.socket = io(this.serverUrl, {
                    transports: ['websocket', 'polling'],
                    reconnection: true,
                    reconnectionDelay: 1000,
                    reconnectionAttempts: 5
                });
                
                this.setupSocketListeners();
                
                this.socket.on('connect', () => {
                    console.log('Socket connected to server');
                    this.initializePeer().then(resolve).catch(reject);
                });
                
                this.socket.on('connect_error', (error) => {
                    console.error('Socket connection error:', error);
                    reject(new Error('Could not connect to server'));
                });
                
                // Timeout for connection
                setTimeout(() => {
                    if (!this.socket.connected) {
                        reject(new Error('Connection timeout'));
                    }
                }, 10000);
                
            } catch (error) {
                reject(error);
            }
        });
    }
    
    async initializePeer() {
        return new Promise((resolve, reject) => {
            const url = new URL(this.serverUrl);
            
            this.peer = new Peer({
                host: url.hostname,
                port: url.port || (url.protocol === 'https:' ? 443 : 80),
                path: '/peerjs',
                secure: url.protocol === 'https:',
                debug: 1
            });
            
            this.peer.on('open', (id) => {
                console.log('Peer connected with ID:', id);
                resolve();
            });
            
            this.peer.on('error', (error) => {
                console.error('Peer error:', error);
                // Continue without peer - will use socket fallback
                if (error.type === 'network' || error.type === 'server-error') {
                    console.log('Will use Socket.io fallback');
                    resolve();
                }
            });
            
            // Timeout for peer
            setTimeout(() => {
                if (!this.peer.id) {
                    console.log('Peer timeout, using Socket.io fallback');
                    resolve();
                }
            }, 5000);
        });
    }
    
    setupSocketListeners() {
        this.socket.on('disconnect', () => {
            console.log('Socket disconnected');
            this.isConnected = false;
            if (this.callbacks.onDisconnected) {
                this.callbacks.onDisconnected();
            }
        });
        
        this.socket.on('phone-disconnected', () => {
            console.log('Phone disconnected');
            this.isConnected = false;
            this.dataConnection = null;
            if (this.callbacks.onDisconnected) {
                this.callbacks.onDisconnected();
            }
        });
        
        // Fallback: receive hand data via socket
        this.socket.on('hand-data', (data) => {
            this.processHandData(data);
        });
    }
    
    async joinRoom(roomCode) {
        return new Promise((resolve, reject) => {
            this.roomCode = roomCode.toUpperCase();
            
            this.socket.emit('join-room', this.roomCode, (response) => {
                if (response.success) {
                    console.log('Joined room:', this.roomCode);
                    
                    // Try to establish WebRTC connection
                    if (this.peer && response.phoneId) {
                        this.connectToPeer(response.phoneId);
                    }
                    
                    this.isConnected = true;
                    
                    if (this.callbacks.onConnected) {
                        this.callbacks.onConnected();
                    }
                    
                    // Start latency measurement
                    this.startLatencyMeasurement();
                    
                    resolve(response);
                } else {
                    reject(new Error(response.error || 'Failed to join room'));
                }
            });
        });
    }
    
    connectToPeer(peerId) {
        if (!this.peer || !this.peer.id) {
            console.log('Peer not available, using socket fallback');
            return;
        }
        
        console.log('Connecting to phone peer:', peerId);
        
        const conn = this.peer.connect(peerId, {
            reliable: false,
            serialization: 'json'
        });
        
        conn.on('open', () => {
            console.log('WebRTC data channel opened');
            this.dataConnection = conn;
        });
        
        conn.on('data', (data) => {
            this.processHandData(data);
        });
        
        conn.on('close', () => {
            console.log('WebRTC data channel closed');
            this.dataConnection = null;
        });
        
        conn.on('error', (error) => {
            console.error('WebRTC error:', error);
            this.dataConnection = null;
        });
    }
    
    processHandData(data) {
        // Decompress data
        const handData = this.decompressData(data);
        
        // Calculate latency from timestamp
        const now = performance.now();
        const packetLatency = now - handData.timestamp;
        this.updateLatency(packetLatency);
        
        if (this.callbacks.onHandData) {
            this.callbacks.onHandData(handData);
        }
    }
    
    decompressData(data) {
        // Decompress the compact format back to full format
        return {
            timestamp: data.t,
            hands: data.h.map(hand => ({
                handedness: hand.s === 'R' ? 'Right' : 'Left',
                confidence: hand.c,
                landmarks: hand.l,
                gesture: {
                    type: hand.g.t,
                    confidence: hand.g.c,
                    data: hand.g.d
                }
            }))
        };
    }
    
    updateLatency(packetLatency) {
        this.latencyHistory.push(packetLatency);
        
        if (this.latencyHistory.length > 30) {
            this.latencyHistory.shift();
        }
        
        // Average latency
        this.latency = Math.round(
            this.latencyHistory.reduce((a, b) => a + b, 0) / this.latencyHistory.length
        );
        
        if (this.callbacks.onLatencyUpdate) {
            this.callbacks.onLatencyUpdate(this.latency);
        }
    }
    
    startLatencyMeasurement() {
        // Measure round-trip latency periodically
        setInterval(() => {
            if (this.isConnected) {
                const start = performance.now();
                this.socket.emit('ping', start, (timestamp) => {
                    const rtt = performance.now() - timestamp;
                    // Already tracking latency from hand data packets
                });
            }
        }, 5000);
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
    }
    
    on(event, callback) {
        if (this.callbacks.hasOwnProperty(event)) {
            this.callbacks[event] = callback;
        }
    }
    
    getConnectionInfo() {
        return {
            isConnected: this.isConnected,
            roomCode: this.roomCode,
            latency: this.latency,
            usingWebRTC: this.dataConnection !== null
        };
    }
}
