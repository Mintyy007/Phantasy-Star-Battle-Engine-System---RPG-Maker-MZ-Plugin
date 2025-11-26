/*:
 * @target MZ
 * @plugindesc v1.4 - Front-view actor battlers (hide on action + full compatibility)
 * @author Mintyy Works
 * @author Mintyy Works Rosetta
 * @url https://mintyyworks.itch.io/
 *
 * @help
 * Displays front-view actor battlers (from img/pictures).
 * - Automatically hides when actor is performing an action (skill/attack)
 * - Centers actors depending on party size
 * - Fully compatible with battle system calls (no missing method errors)
 *
 * @param ActorBattlers
 * @type struct<ActorBattler>[]
 * @default []
 * @text Actor Battler Images
 *
 * @param BaseY
 * @type number
 * @default 520
 * @text Base Y
 *
 * @param Spacing
 * @type number
 * @default 220
 * @text Horizontal Spacing
 */

/*~struct~ActorBattler:
 * @param ActorId
 * @type actor
 * @default 1
 * @text Actor
 *
 * @param BattlerImage
 * @type file
 * @dir img/pictures
 * @text Picture
 */

(() => {
    const pluginName = "Mintyy_CustomActorSpritesMZ";
    const params = PluginManager.parameters(pluginName);
    const actorBattlers = JSON.parse(params["ActorBattlers"] || "[]").map(s => JSON.parse(s));
    const baseY = Number(params["BaseY"] || 520);
    const spacing = Number(params["Spacing"] || 220);

    const getActorBattler = (id) => {
        const entry = actorBattlers.find(e => Number(e.ActorId) === id);
        return entry ? entry.BattlerImage : null;
    };

    //=============================================================================
    // Sprite_FrontActor
    //=============================================================================

    function Sprite_FrontActor() {
        this.initialize(...arguments);
    }

    Sprite_FrontActor.prototype = Object.create(Sprite.prototype);
    Sprite_FrontActor.prototype.constructor = Sprite_FrontActor;

    Sprite_FrontActor.prototype.initialize = function(actor) {
        Sprite.prototype.initialize.call(this);
        this._battler = null;
        this._battlerName = null;
        this._homeX = 0;
        this._homeY = 0;
        this._isHidden = false;

        // Movement
        this._moveStartX = 0;
        this._moveStartY = 0;
        this._moveTargetX = 0;
        this._moveTargetY = 0;
        this._moveDuration = 0;
        this._moveCount = 0;
        this._moving = false;

        // Effect flags
        this._isEffecting = false;
        this._effectDuration = 0;

        this.anchor.x = 0.5;
        this.anchor.y = 1.0;

        if (actor) this.setBattler(actor);
    };

    Sprite_FrontActor.prototype.setBattler = function(actor) {
        this._battler = actor;
        this._battlerName = getActorBattler(actor.actorId());
        if (this._battlerName) {
            this.bitmap = ImageManager.loadPicture(this._battlerName);
            this.bitmap.addLoadListener(() => this.updatePositionToHome());
        } else {
            this.bitmap = Bitmap.emptyBitmap();
        }
    };

    Sprite_FrontActor.prototype.setHome = function(x, y) {
        this._homeX = x;
        this._homeY = y;
        this._moving = false;
        this._moveCount = 0;
        this.updatePositionToHome();
    };

    Sprite_FrontActor.prototype.updatePositionToHome = function() {
        this.x = this._homeX;
        this.y = this._homeY;
    };

    //--------------------------------------------------------------------------
    // Movement compatibility
    //--------------------------------------------------------------------------

    Sprite_FrontActor.prototype.startMove = function(x, y, duration) {
        duration = Math.max(1, Math.floor(duration || 8));
        this._moveStartX = this.x;
        this._moveStartY = this.y;
        this._moveTargetX = x;
        this._moveTargetY = y;
        this._moveDuration = duration;
        this._moveCount = 0;
        this._moving = true;
    };

    Sprite_FrontActor.prototype.isMoving = function() {
        return !!this._moving;
    };

    Sprite_FrontActor.prototype.updateMovement = function() {
        if (!this._moving) return;
        this._moveCount++;
        const d = this._moveDuration;
        const t = Math.min(1, this._moveCount / d);
        this.x = this._moveStartX + (this._moveTargetX - this._moveStartX) * t;
        this.y = this._moveStartY + (this._moveTargetY - this._moveStartY) * t;
        if (this._moveCount >= d) {
            this._moving = false;
            this.setHome(this._moveTargetX, this._moveTargetY);
        }
    };

    //--------------------------------------------------------------------------
    // Effect compatibility (fix for "isEffecting is not a function")
    //--------------------------------------------------------------------------

    Sprite_FrontActor.prototype.isEffecting = function() {
        return this._isEffecting;
    };

    Sprite_FrontActor.prototype.startEffect = function() {
        this._isEffecting = true;
        this._effectDuration = 20;
    };

    Sprite_FrontActor.prototype.endEffect = function() {
        this._isEffecting = false;
        this._effectDuration = 0;
    };

    Sprite_FrontActor.prototype.updateEffect = function() {
        if (this._effectDuration > 0) {
            this._effectDuration--;
            if (this._effectDuration <= 0) this.endEffect();
        }
    };

    Sprite_FrontActor.prototype.isDamagePopupRequested = function() {
        return false; // disable damage popups for this sprite
    };

    //--------------------------------------------------------------------------
    // Update
    //--------------------------------------------------------------------------

    Sprite_FrontActor.prototype.update = function() {
        Sprite.prototype.update.call(this);
        if (!this._battler) return;

        this.updateMovement();
        this.updateEffect();

        // Hide when acting
        if (this._battler.isActing && this._battler.isActing()) {
            if (!this._isHidden) this.fadeOut();
        } else {
            if (this._isHidden) this.fadeIn();
        }
		
		if ($gameSystem.fadeActorWhenVictory) {
			if (!this._isHidden) this.fadeOut();
		}

        // Visibility if dead
        if (this._battler.isAlive && typeof this._battler.isAlive === "function") {
            if (!this._isHidden) {
                this.opacity = this._battler.isAlive() ? 255 : 128;
            }
        }
    };

    //--------------------------------------------------------------------------
    // Visual helpers
    //--------------------------------------------------------------------------

    Sprite_FrontActor.prototype.fadeOut = function() {
        this._isHidden = true;
        this.opacity = 0;
    };

    Sprite_FrontActor.prototype.fadeIn = function() {
        this._isHidden = false;
        this.opacity = 255;
    };

    // Stubs for compatibility
    Sprite_FrontActor.prototype.startMotion = function() {};
    Sprite_FrontActor.prototype.clearMotion = function() {};
    Sprite_FrontActor.prototype.startAttackMotion = function() {};
    Sprite_FrontActor.prototype.setupWeaponAnimation = function() {};
    Sprite_FrontActor.prototype.refreshMotion = function() {};

    //--------------------------------------------------------------------------
    // Override createActors
    //--------------------------------------------------------------------------

    const _Spriteset_Battle_createActors = Spriteset_Battle.prototype.createActors;
    Spriteset_Battle.prototype.createActors = function() {
        if ($gameSystem.isSideView()) {
            _Spriteset_Battle_createActors.call(this);
            return;
        }

        this._actorSprites = [];
        const members = $gameParty.battleMembers();
        const total = members.length;
        const screenW = Graphics.width;
		var startX = null;

        let positionsX = [];
        if (total === 1) positionsX = [screenW / 2];
        if (total === 2) {
            positionsX = [screenW / 2 - spacing / 2, screenW / 2 + spacing / 2];
		}
        if (total === 3) {
            positionsX = [screenW / 2 - spacing, screenW / 2, screenW / 2 + spacing];
		} else {
			// auto tighter spacing the more actors there are
			let finalSpacing = spacing;
			if (total >= 5) finalSpacing *= 0.65; // tune this line
			if (total >= 8) finalSpacing *= 1; // tune this line more if needed

			startX = screenW / 2 - ((total - 1) * finalSpacing) / 2;
			positionsX = Array.from({ length: total }, (_, i) => startX + i * finalSpacing);
		}

        for (let i = 0; i < total; i++) {
            const actor = members[i];
            const sprite = new Sprite_FrontActor();
            if (actor) sprite.setBattler(actor);
            const x = positionsX[i] !== undefined ? positionsX[i] : screenW / 2;
            sprite.setHome(x, baseY);
            this._battleField.addChild(sprite);
            this._actorSprites.push(sprite);
        }
    };
	
// --- Compatibility: checkBattler ---
/**
 * checkBattler(battler?)
 * - If battler is supplied: return whether this sprite's battler equals it.
 * - If no arg: return true if this sprite currently has a battler (and that battler is still valid).
 */
Sprite_FrontActor.prototype.checkBattler = function(battler) {
    if (battler !== undefined) {
        return this._battler === battler;
    }
    if (!this._battler) return false;
    // If battler provides isAlive/isDead methods, prefer using them to decide validity.
    if (typeof this._battler.isAlive === 'function') {
        // Alive or not doesn't necessarily mean invalid, but return true if the battler still exists.
        return true;
    }
    return true;
};
	
	
})();
