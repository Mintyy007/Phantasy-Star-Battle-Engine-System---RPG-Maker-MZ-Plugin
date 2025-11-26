/*:
 * @target MZ
 * @plugindesc [v1.1] Animates front-view enemy sprites with scaling and attack/skill animations via note tags.
 * @author Mintyy Works Rosetta
 * @url https://mintyyworks.itch.io/
 *
 * @help
 * This plugin animates front-view enemies by cycling through numbered
 * frames (e.g., Goblin_0.png, Goblin_1.png, Goblin_2.png), and allows
 * scaling enemies up or down using note tags.
 *
 * ───────────────
 *  📘 NOTETAGS
 * ───────────────
 * <enemy_animation_speed: x>
 *    → x = number of frames to wait before advancing animation.
 *
 * <scale: x>
 *    → x = scale factor (1 = normal, 2 = double size, 0.5 = half size)
 *
 * <en_atk: spriteName, frameCount>
 *    → spriteName = filename (no extension) in img/enemies/
 *    → frameCount = number of animation frames for the attack
 *
 * <en_skl: spriteName, frameCount>
 *    → Same format, used for skill animations.
 *
 * ───────────────
 *  💡 EXAMPLE
 * ───────────────
 * Enemy: Goblin
 * Note:
 *   <enemy_animation_speed: 3>
 *   <scale: 1.5>
 *   <en_atk: Goblin_Attack, 4>
 *   <en_skl: Goblin_Skill, 5>
 *
 *  ➤ Idle: cycles Goblin_0.png → Goblin_1.png → Goblin_2.png
 *  ➤ When attacking: plays Goblin_Attack_0 → Goblin_Attack_3
 *  ➤ When using skill: plays Goblin_Skill_0 → Goblin_Skill_4
 *  ➤ Scaled to 150% of normal size.
 *
 * Works only with front-view battle system.
 */

(() => {

    //--------------------------------------------------------------------------
    // Sprite_Enemy modifications
    //--------------------------------------------------------------------------

    const _Sprite_Enemy_initMembers = Sprite_Enemy.prototype.initMembers;
    Sprite_Enemy.prototype.initMembers = function() {
        _Sprite_Enemy_initMembers.call(this);
        this._frameIndex = 0;
        this._frameWait = 0;
        this._animationSpeed = 10;
        this._baseName = "";
        this._frameCount = 1;
        this._isActionAnim = false;
        this._actionType = null;
        this._scaleFactor = 1.0;
    };

    const _Sprite_Enemy_setBattler = Sprite_Enemy.prototype.setBattler;
    Sprite_Enemy.prototype.setBattler = function(battler) {
        _Sprite_Enemy_setBattler.call(this, battler);
        if (battler && battler.enemy()) {
            this._enemyData = battler.enemy();
            this.setupEnemyAnimation();
        }
    };

    Sprite_Enemy.prototype.setupEnemyAnimation = function() {
        const notes = this._enemyData.note;

        const speedMatch = notes.match(/<enemy_animation_speed:\s*(\d+)>/i);
        this._animationSpeed = speedMatch ? Number(speedMatch[1]) : 10;

        const scaleMatch = notes.match(/<scale:\s*([\d.]+)>/i);
        this._scaleFactor = scaleMatch ? Number(scaleMatch[1]) : 1.0;
        this.scale.set(this._scaleFactor, this._scaleFactor);
		// this.anchor.set(0.5, 0.5); // center anchor for proper scaling
		// this.y += this.bitmap ? this.bitmap.height * (this._scaleFactor - 1) / 2 : 0;

        this._baseName = this._enemyData.battlerName;
        this._frameCount = this.countAvailableFrames(this._baseName);
    };

    Sprite_Enemy.prototype.countAvailableFrames = function(baseName) {
        // Can’t easily check files at runtime; assume 3 default frames.
        return 3;
    };

    const _Sprite_Enemy_update = Sprite_Enemy.prototype.update;
    Sprite_Enemy.prototype.update = function() {
        _Sprite_Enemy_update.call(this);
        if (!this._enemyData) return;
        this.updateEnemyAnimation();
    };

    Sprite_Enemy.prototype.updateEnemyAnimation = function() {
        if (this._isActionAnim) return; // skip idle anim while attacking
        if (++this._frameWait >= this._animationSpeed) {
            this._frameWait = 0;
            this._frameIndex = (this._frameIndex + 1) % this._frameCount;
            this.updateBitmapFrame();
        }
    };

Sprite_Enemy.prototype.updateBitmapFrame = function() {
    const name = `${this._baseName}_${this._frameIndex}`;
    this.bitmap = ImageManager.loadEnemy(name);
    this.bitmap.smooth = false;

    // Apply basic pixi settings immediately if baseTexture exists
    if (this.bitmap.baseTexture) {
        this.bitmap.baseTexture.scaleMode = PIXI.SCALE_MODES.NEAREST;
        this.bitmap.baseTexture.wrapMode = PIXI.WRAP_MODES.CLAMP;
    }

    // Ensure anchor is bottom-center so scaling grows upward
    this.anchor.set(0.5, 1);

    // Wait until bitmap is ready then apply exact frame and sizes
    if (this.bitmap.isReady()) {
        this._refreshFrameFixImmediate();
    } else {
        // If not ready, attach listener once
        this.bitmap.addLoadListener(() => this._refreshFrameFixImmediate());
    }
};

Sprite_Enemy.prototype._refreshFrameFixImmediate = function() {
    // Ensure bitmap present and ready
    if (!this.bitmap || !this.bitmap.isReady()) return;

    // Force nearest scaling and clamping
    const baseTex = this.bitmap.baseTexture;
    if (baseTex) {
        baseTex.scaleMode = PIXI.SCALE_MODES.NEAREST;
        baseTex.wrapMode  = PIXI.WRAP_MODES.CLAMP;
    }

    // Use integer dimensions for the frame (no fractions)
    const bw = Math.max(1, Math.floor(this.bitmap.width));
    const bh = Math.max(1, Math.floor(this.bitmap.height));

    // Set the texture/frame to exactly the bitmap size
    // setFrame expects integer px values — this avoids sampling outside the image
    this.setFrame(0, 0, bw, bh);

    // Force the sprite's logical width/height to match the frame (before scaling)
    // This helps Pixi compute proper UVs and avoids stale values causing seams.
    // Note: rmmz uses this._width/this._height internally; set them to exact pixel sizes:
    this._width  = bw;
    this._height = bh;

    // If there's an underlying PIXI texture, bump its _updateID so renderer re-uploads it
    try {
        if (this.texture && this.texture.baseTexture) {
            // private fields, but necessary to ensure update in some Pixi versions
            this.texture._updateID = (this.texture._updateID || 0) + 1;
            this.texture.baseTexture._updateID = (this.texture.baseTexture._updateID || 0) + 1;
        }
    } catch (e) {
        // ignore if not available
    }

    // Reapply scale factor (explicit) after frame set
    this.scale.set(this._scaleFactor, this._scaleFactor);

    // Optionally, nudge position if needed (because anchor is bottom-center)
    // Uncomment or tweak if sprite appears slightly off the ground:
    // this.y = this.y; // keep current y, or adjust by half-delta if desired
};

    //--------------------------------------------------------------------------
    // Action animations (attack, skill)
    //--------------------------------------------------------------------------

    const _Sprite_Enemy_startWhiten = Sprite_Enemy.prototype.startWhiten;
    Sprite_Enemy.prototype.startWhiten = function() {
        this.playEnemyAction("attack");
        _Sprite_Enemy_startWhiten.call(this);
    };

    const _Sprite_Enemy_startMotion = Sprite_Enemy.prototype.startMotion;
    Sprite_Enemy.prototype.startMotion = function(motionType) {
        _Sprite_Enemy_startMotion.call(this, motionType);
        if (motionType === "skill") {
            this.playEnemyAction("skill");
        }
    };

    Sprite_Enemy.prototype.playEnemyAction = function(type) {
        if (!this._enemyData) return;
        const note = this._enemyData.note;

        const tagRegex = type === "attack"
            ? /<en_atk:\s*(.*?),\s*(\d+)>/i
            : /<en_skl:\s*(.*?),\s*(\d+)>/i;

        const match = note.match(tagRegex);
        if (!match) return;

        const spriteName = match[1].trim();
        const frameCount = Number(match[2]);

        this._isActionAnim = true;
        this._frameIndex = 0;
        this._frameWait = 0;

        const animate = () => {
            if (this._frameIndex < frameCount) {
                const name = `${spriteName}_${this._frameIndex}`;
                this.bitmap = ImageManager.loadEnemy(name);
                this.scale.set(this._scaleFactor, this._scaleFactor);
                this._frameIndex++;
                setTimeout(animate, 1000 / 60 * this._animationSpeed);
            } else {
                this._isActionAnim = false;
                this._frameIndex = 0;
                this._frameWait = 0;
                this.updateBitmapFrame();
            }
        };
        animate();
    };

})();
