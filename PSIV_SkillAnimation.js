/*:
 * @target MZ
 * @plugindesc v1.1 - Custom skill animation per actor (stays until skill ends)
 * @author Mintyy Works Rosetta
 * @url https://mintyyworks.itch.io/
 *
 * @help
 * Adds custom per-actor animations for skills that remain visible
 * until the skill execution is finished.
 *
 * Usage:
 *   <skill_anim: "_AtkAnim", 6, true>
 *
 * Parameters:
 *   - "_AtkAnim": suffix added to actor name (e.g. Chaz_AtkAnim)
 *   - 6: number of horizontal frames in the spritesheet
 *   - true: whether the animation appears at the enemy target
 *            (false = plays at actor position)
 *
 * The animation:
 *   - Loads from img/sv_actors/patterns/
 *   - Plays once, holds the final frame
 *   - Disappears automatically when the skill finishes executing
 */

(() => {

    const isBattleScene = () => SceneManager._scene instanceof Scene_Battle;

    // --- Hook Game_Battler.useItem to play skill animation ---
    const _Game_Battler_useItem = Game_Battler.prototype.useItem;
    Game_Battler.prototype.useItem = function(item) {
        _Game_Battler_useItem.call(this, item);

        if (!this.isActor() || !isBattleScene()) return;
        if (!DataManager.isSkill(item)) return;

        const match = item.note.match(/<skill_anim:\s*("?)(.*?)\1\s*,\s*(\d+)(?:\s*,\s*(true|false))?\s*>/i);
        if (!match) return;

        const actor = this;
        const scene = SceneManager._scene;

        const suffix = match[2].trim();
        const frameCount = Number(match[3]);
        const goToTarget = match[4] ? match[4].toLowerCase() === "true" : true;
        const animName = actor.actor().name + suffix;

        scene.showSkillAnimation(actor, animName, frameCount, goToTarget);
    };

    // Store active animations so they can be cleared later
    let activeSkillAnimations = [];

    // --- Scene_Battle: display the custom skill animation ---
    Scene_Battle.prototype.showSkillAnimation = function(battler, spriteName, frameCount, goToTarget = true) {
        if (!this._spriteset) return;

        const action = battler.currentAction();
        const targets = action ? action.makeTargets() : [];
        const target = targets[0];

        const sprite = new Sprite_SkillAnim(spriteName, frameCount);
        const battlefield = this._spriteset._battleField;
        battlefield.addChild(sprite);
        activeSkillAnimations.push(sprite);

        let refSprite = null;
        if (goToTarget && target && target.isEnemy()) {
            refSprite = this._spriteset._enemySprites.find(es => es._enemy === target);
        } else {
            refSprite = this._spriteset._actorSprites.find(as => as._battler === battler);
        }

        if (refSprite) {
            sprite.x = refSprite.x;
            sprite.y = refSprite.y;
            sprite._targetSprite = refSprite;
        } else {
            // Fallback to a battlefield position (for front view or missing target)
            const battlefield = this._spriteset ? (this._spriteset._battleField || this._spriteset) : null;
            const desiredScreenX = Math.floor(Graphics.width / 2);
            const desiredScreenY = Math.floor(Graphics.height - 205);
            if (battlefield) {
                const localX = desiredScreenX - battlefield.x;
                const localY = desiredScreenY - battlefield.y;
                sprite.x = localX;
                sprite.y = localY;
            } else {
                sprite.x = desiredScreenX;
                sprite.y = desiredScreenY;
            }
        }

        // Play animation but don’t auto-remove it
        sprite.play(() => {
            sprite._finished = true; // mark finished (stop advancing frames)
        });
    };

    // --- When skill ends, remove active animation sprites ---
    const _BattleManager_endAction = BattleManager.endAction;
    BattleManager.endAction = function() {
        _BattleManager_endAction.call(this);

        // Clean up all completed skill animations
        if (SceneManager._scene && SceneManager._scene._spriteset) {
            const battlefield = SceneManager._scene._spriteset._battleField;
            for (const sprite of activeSkillAnimations) {
                if (sprite && battlefield.children.includes(sprite)) {
                    battlefield.removeChild(sprite);
                }
            }
            activeSkillAnimations = [];
        }
    };

    // --- Sprite class for skill animations ---
    class Sprite_SkillAnim extends Sprite {
        constructor(imageName, frameCount) {
            super();
            this._frameIndex = 0;
            this._frameCount = frameCount || 1;
            this._frameWidth = 0;
            this._frameHeight = 0;
            this._tick = 0;
            this._speed = 6;
            this._onComplete = null;
            this._targetSprite = null;
            this._finished = false;

            this.bitmap = ImageManager.loadBitmap("img/sv_actors/patterns/", imageName);
            this.bitmap.addLoadListener(() => {
                this._frameWidth = this.bitmap.width / this._frameCount;
                this._frameHeight = this.bitmap.height;
                this.setFrame(0, 0, this._frameWidth, this._frameHeight);
                this.anchor.x = 0.5;
                this.anchor.y = 1;
            });
        }

        play(onComplete) {
            this._onComplete = onComplete;
        }

        update() {
            super.update();

            // Follow target sprite if any
            if (this._targetSprite) {
                this.x = this._targetSprite.x;
                this.y = this._targetSprite.y;
            }

            if (!this.bitmap || !this.bitmap.isReady() || this._finished) return;

            this._tick++;
            if (this._tick >= this._speed) {
                this._tick = 0;
                this._frameIndex++;
                if (this._frameIndex >= this._frameCount) {
                    this._frameIndex = this._frameCount - 1; // Stay on last frame
                    this._finished = true;
                    if (this._onComplete) this._onComplete();
                    return;
                }
                this.setFrame(
                    this._frameWidth * this._frameIndex,
                    0,
                    this._frameWidth,
                    this._frameHeight
                );
            }
        }
    }

    window.Sprite_SkillAnim = Sprite_SkillAnim;

})();
