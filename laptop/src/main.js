/**
 * Main Entry Point - Hand Physics Sandbox
 * Orchestrates all modules and manages application state
 */

import { NetworkManager } from './network.js';
import { HandProcessor } from './hand-processor.js';
import { GestureRecognizer } from './gesture-recognizer.js';
import { PhysicsWorld } from './physics-world.js';
import { SceneRenderer } from './scene-renderer.js';
import { InputHandler } from './input-handler.js';
import { UIManager } from './ui-manager.js';
import { SaveLoadManager } from './save-load.js';

class HandPhysicsApp {
    constructor() {
        this.network = null;
        this.handProcessor = null;
        this.gestureRecognizer = null;
        this.physicsWorld = null;
        this.sceneRenderer = null;
        this.inputHandler = null;
        this.uiManager = null;
        this.saveLoadManager = null;
        
        this.isRunning = false;
        this.lastTime = 0;
        this.frameCount = 0;
        this.fpsTime = 0;
        this.currentFPS = 60;
        
        this.settings = {
            gravity: 9.82,
            timeScale: 1.0,
            throwPower: 2.0,
            handVisualization: 'spheres',
            shadows: true,
            showGrid: true
        };
    }
    
    async initialize() {
        console.log('Initializing Hand Physics Sandbox...');
        
        // Get canvas element
        const canvas = document.getElementById('canvas');
        
        // Initialize all modules
        this.sceneRenderer = new SceneRenderer(canvas, this.settings);
        await this.sceneRenderer.initialize();
        
        this.physicsWorld = new PhysicsWorld(this.settings);
        this.physicsWorld.initialize();
        
        this.handProcessor = new HandProcessor();
        this.gestureRecognizer = new GestureRecognizer();
        
        this.inputHandler = new InputHandler(
            this.physicsWorld,
            this.sceneRenderer,
            this.gestureRecognizer,
            this.settings
        );
        
        this.network = new NetworkManager();
        this.setupNetworkCallbacks();
        
        this.uiManager = new UIManager(this);
        this.uiManager.initialize();
        
        this.saveLoadManager = new SaveLoadManager(this.physicsWorld, this.sceneRenderer);
        
        // Add some initial objects
        this.spawnInitialObjects();
        
        console.log('Initialization complete');
    }
    
    setupNetworkCallbacks() {
        this.network.on('onHandData', (data) => {
            // Process hand data
            const processedData = this.handProcessor.process(data);
            
            // Recognize gestures
            const gestures = this.gestureRecognizer.recognize(processedData);
            
            // Handle input
            this.inputHandler.handleHandInput(processedData, gestures);
            
            // Update hand visualization
            this.sceneRenderer.updateHands(processedData);
            
            // Update UI
            this.uiManager.updateGestureDisplay(gestures);
        });
        
        this.network.on('onConnected', () => {
            this.start();
            this.uiManager.showAppScreen();
            this.uiManager.setConnectionStatus(true);
        });
        
        this.network.on('onDisconnected', () => {
            this.uiManager.setConnectionStatus(false);
        });
        
        this.network.on('onLatencyUpdate', (latency) => {
            this.uiManager.updateLatency(latency);
        });
    }
    
    spawnInitialObjects() {
        // Spawn a few objects to start with
        this.physicsWorld.spawnObject('cube', { x: 0, y: 1, z: 0 }, { material: 'wood' });
        this.physicsWorld.spawnObject('sphere', { x: 0.5, y: 1.5, z: -0.3 }, { material: 'rubber', color: 0xff4444 });
        this.physicsWorld.spawnObject('cube', { x: -0.4, y: 2, z: 0.2 }, { size: 'small', material: 'metal' });
        
        // Sync visuals
        this.sceneRenderer.syncWithPhysics(this.physicsWorld.getBodies());
    }
    
    start() {
        if (this.isRunning) return;
        
        this.isRunning = true;
        this.lastTime = performance.now();
        this.animate();
        
        console.log('Application started');
    }
    
    stop() {
        this.isRunning = false;
    }
    
    animate() {
        if (!this.isRunning) return;
        
        requestAnimationFrame(() => this.animate());
        
        const currentTime = performance.now();
        const deltaTime = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;
        
        // Calculate FPS
        this.frameCount++;
        if (currentTime - this.fpsTime >= 1000) {
            this.currentFPS = this.frameCount;
            this.frameCount = 0;
            this.fpsTime = currentTime;
            this.uiManager.updateFPS(this.currentFPS);
        }
        
        // Step physics
        this.physicsWorld.step(deltaTime * this.settings.timeScale);
        
        // Sync renderer with physics
        this.sceneRenderer.syncWithPhysics(this.physicsWorld.getBodies());
        
        // Update input handler (for held objects)
        this.inputHandler.update(deltaTime);
        
        // Render scene
        this.sceneRenderer.render();
        
        // Update object count
        this.uiManager.updateObjectCount(this.physicsWorld.getObjectCount());
    }
    
    async connect(roomCode) {
        try {
            await this.network.initialize();
            await this.network.joinRoom(roomCode);
            return true;
        } catch (error) {
            console.error('Connection failed:', error);
            throw error;
        }
    }
    
    disconnect() {
        this.network.disconnect();
        this.stop();
        this.uiManager.showConnectionScreen();
    }
    
    spawnObject(type, options = {}) {
        const position = options.position || { x: 0, y: 2, z: 0 };
        this.physicsWorld.spawnObject(type, position, options);
        this.sceneRenderer.syncWithPhysics(this.physicsWorld.getBodies());
    }
    
    spawnStack() {
        const types = ['cube', 'cube', 'cube', 'sphere', 'cube'];
        types.forEach((type, i) => {
            const delay = i * 100;
            setTimeout(() => {
                this.spawnObject(type, {
                    position: { x: 0, y: 0.5 + i * 0.25, z: 0 },
                    size: 'small'
                });
            }, delay);
        });
    }
    
    clearObjects() {
        this.physicsWorld.clearAllObjects();
        this.sceneRenderer.clearObjects();
    }
    
    updateSetting(key, value) {
        this.settings[key] = value;
        
        switch (key) {
            case 'gravity':
                this.physicsWorld.setGravity(value);
                break;
            case 'shadows':
                this.sceneRenderer.setShadows(value);
                break;
            case 'showGrid':
                this.sceneRenderer.setGridVisible(value);
                break;
            case 'handVisualization':
                this.sceneRenderer.setHandVisualization(value);
                break;
        }
    }
    
    saveScene(name) {
        return this.saveLoadManager.save(name);
    }
    
    loadScene(name) {
        const success = this.saveLoadManager.load(name);
        if (success) {
            this.sceneRenderer.syncWithPhysics(this.physicsWorld.getBodies());
        }
        return success;
    }
    
    getSavedScenes() {
        return this.saveLoadManager.getSavedScenes();
    }
    
    deleteScene(name) {
        return this.saveLoadManager.delete(name);
    }
    
    exportScene() {
        return this.saveLoadManager.export();
    }
    
    importScene(json) {
        const success = this.saveLoadManager.import(json);
        if (success) {
            this.sceneRenderer.syncWithPhysics(this.physicsWorld.getBodies());
        }
        return success;
    }
}

// Initialize application when DOM is ready
document.addEventListener('DOMContentLoaded', async () => {
    window.app = new HandPhysicsApp();
    await window.app.initialize();
});
