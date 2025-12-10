/**
 * Save/Load Manager Module
 * Handles scene persistence using localStorage
 */

export class SaveLoadManager {
    constructor(physicsWorld, sceneRenderer) {
        this.physics = physicsWorld;
        this.renderer = sceneRenderer;
        
        this.STORAGE_KEY = 'hand_physics_scenes';
        this.MAX_SAVES = 10;
        
        // Auto-save timer
        this.autoSaveInterval = null;
        this.lastAutoSave = 0;
    }
    
    startAutoSave(intervalMs = 60000) {
        this.autoSaveInterval = setInterval(() => {
            this.autoSave();
        }, intervalMs);
    }
    
    stopAutoSave() {
        if (this.autoSaveInterval) {
            clearInterval(this.autoSaveInterval);
            this.autoSaveInterval = null;
        }
    }
    
    autoSave() {
        const scenes = this.getStoredScenes();
        const autoSaveSlot = scenes.find(s => s.isAutoSave);
        
        const sceneData = this.physics.getSceneData();
        
        if (sceneData.length === 0) return;
        
        const saveData = {
            name: 'Auto-save',
            timestamp: Date.now(),
            isAutoSave: true,
            settings: {
                gravity: this.physics.settings.gravity,
                timeScale: this.physics.settings.timeScale
            },
            objects: sceneData
        };
        
        if (autoSaveSlot) {
            const index = scenes.findIndex(s => s.isAutoSave);
            scenes[index] = saveData;
        } else {
            scenes.unshift(saveData);
        }
        
        this.storeScenes(scenes);
        this.lastAutoSave = Date.now();
    }
    
    save(name) {
        const scenes = this.getStoredScenes();
        
        // Check if name already exists
        const existingIndex = scenes.findIndex(s => s.name === name && !s.isAutoSave);
        
        const sceneData = this.physics.getSceneData();
        
        const saveData = {
            name,
            timestamp: Date.now(),
            isAutoSave: false,
            settings: {
                gravity: this.physics.settings.gravity,
                timeScale: this.physics.settings.timeScale
            },
            objects: sceneData
        };
        
        if (existingIndex >= 0) {
            scenes[existingIndex] = saveData;
        } else {
            // Remove oldest if at max
            const userSaves = scenes.filter(s => !s.isAutoSave);
            if (userSaves.length >= this.MAX_SAVES) {
                // Find and remove oldest
                const oldest = scenes.reduce((oldest, s, i) => {
                    if (s.isAutoSave) return oldest;
                    if (oldest === null) return i;
                    return s.timestamp < scenes[oldest].timestamp ? i : oldest;
                }, null);
                
                if (oldest !== null) {
                    scenes.splice(oldest, 1);
                }
            }
            
            scenes.push(saveData);
        }
        
        this.storeScenes(scenes);
        
        console.log(`Scene saved: ${name}`);
        return true;
    }
    
    load(name) {
        const scenes = this.getStoredScenes();
        const scene = scenes.find(s => s.name === name);
        
        if (!scene) {
            console.warn(`Scene not found: ${name}`);
            return false;
        }
        
        // Load settings
        if (scene.settings) {
            if (scene.settings.gravity !== undefined) {
                this.physics.setGravity(scene.settings.gravity);
            }
        }
        
        // Load objects
        this.physics.loadSceneData(scene.objects);
        
        console.log(`Scene loaded: ${name}`);
        return true;
    }
    
    delete(name) {
        const scenes = this.getStoredScenes();
        const index = scenes.findIndex(s => s.name === name);
        
        if (index >= 0) {
            scenes.splice(index, 1);
            this.storeScenes(scenes);
            console.log(`Scene deleted: ${name}`);
            return true;
        }
        
        return false;
    }
    
    getSavedScenes() {
        return this.getStoredScenes()
            .map(s => ({
                name: s.name,
                timestamp: s.timestamp,
                isAutoSave: s.isAutoSave,
                objectCount: s.objects.length
            }))
            .sort((a, b) => b.timestamp - a.timestamp);
    }
    
    export() {
        const sceneData = this.physics.getSceneData();
        
        return {
            version: '1.0',
            name: `Scene_${Date.now()}`,
            timestamp: Date.now(),
            settings: {
                gravity: this.physics.settings.gravity,
                timeScale: this.physics.settings.timeScale
            },
            objects: sceneData
        };
    }
    
    import(data) {
        if (!data || !data.objects) {
            console.warn('Invalid scene data');
            return false;
        }
        
        // Load settings
        if (data.settings) {
            if (data.settings.gravity !== undefined) {
                this.physics.setGravity(data.settings.gravity);
            }
        }
        
        // Load objects
        this.physics.loadSceneData(data.objects);
        
        console.log(`Scene imported: ${data.name || 'Unnamed'}`);
        return true;
    }
    
    getStoredScenes() {
        try {
            const stored = localStorage.getItem(this.STORAGE_KEY);
            return stored ? JSON.parse(stored) : [];
        } catch (error) {
            console.error('Failed to load scenes:', error);
            return [];
        }
    }
    
    storeScenes(scenes) {
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(scenes));
        } catch (error) {
            console.error('Failed to save scenes:', error);
            
            // Try to clear old data if storage is full
            if (error.name === 'QuotaExceededError') {
                const minScenes = scenes.slice(0, 3);
                localStorage.setItem(this.STORAGE_KEY, JSON.stringify(minScenes));
            }
        }
    }
    
    clearAll() {
        localStorage.removeItem(this.STORAGE_KEY);
    }
}
