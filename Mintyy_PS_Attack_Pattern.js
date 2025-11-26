/*:
 * @target MZ
 * @plugindesc v2.2 - Unified skill & weapon custom animations (fix: skill tags always work; single dual-wield anim)
 * @author Mintyy Works Rosetta
 * @url https://mintyyworks.itch.io/
 * @help
 * Tags:
 *  Skill: <spec_skill_anim: "_AtkAnim", 6, true>
 *  Weapon: <spec_atk_anim: "_AtkAnim", 6, true>
 *  Weapon override (dual-wield): <spec_atk_anim_override: "_AtkAnim", 6, true>
 *
 * Behavior:
 * - If a skill has <spec_skill_anim>, it WILL play.
 * - If the used skill is the actor's normal attack (attackSkillId) and the skill has NO <spec_skill_anim>,
 *   the plugin will look at equipped weapons for <spec_atk_anim_override> (dual-wield) or <spec_atk_anim>.
 * - Dual-wield plays only one animation (first override found, else first weapon tag found).
 * - goToTarget true -> plays at enemy position; false -> plays at actor position.
 * - Images load from img/sv_actors/patterns/ActorName + suffix.png
 */

(() => {
    const isBattleScene = () => SceneManager._scene instanceof Scene_Battle;

    // --- Hook Game_Battler.useItem: unified timing for skills and weapon attacks ---
    const _Game_Battler_useItem = Game_Battler.prototype.useItem;
    Game_Battler.prototype.useItem = function(item) {
        _Game_Battler_useItem.call(this, item);

        if (!this.isActor() || !isBattleScene()) return;
        const actor = this;
        const scene = SceneManager._scene;
        const isSkill = DataManager.isSkill(item);
        const isAttack = isSkill && item.id === actor.attackSkillId();

        // FIRST: skill tag always takes precedence if present
        if (isSkill) {
            const skillMatch = item.note.match(/<spec_skill_anim:\s*("?)(.*?)\1\s*,\s*(\d+)(?:\s*,\s*(true|false))?\s*>/i);
            if (skillMatch) {
                const suffix = skillMatch[2].trim();
                const frames = Number(skillMatch[3]);
                const goToTarget = skillMatch[4] ? skillMatch[4].toLowerCase() === "true" : true;
                const animName = actor.actor().name + suffix;
                scene.showCustomAttackAnimation(actor, animName, frames, goToTarget);
                // if skill has its own tag, do NOT run weapon-based animation for the attack skill
                return;
            }
        }

        // If this is the normal attack skill (and no skill tag was present), check weapons
        if (isAttack) {
            const equips = actor._equips.map(e => e.object()).filter(e => e && DataManager.isWeapon(e));
            if (equips.length === 0) return;

            const dualWield = equips.length >= 2;
            let chosenMatch = null;

            // If dual-wield, try to find an override on any weapon (first found)
            if (dualWield) {
                for (const weapon of equips) {
                    const m = weapon.note.match(/<spec_atk_anim_override:\s*("?)(.*?)\1\s*,\s*(\d+)(?:\s*,\s*(true|false))?\s*>/i);
                    if (m) { chosenMatch = m; break; }
                }
            }

            // If no override (or not dual-wield), find the first regular weapon tag
            if (!chosenMatch) {
                for (const weapon of equips) {
                    const m = weapon.note.match(/<spec_atk_anim:\s*("?)(.*?)\1\s*,\s*(\d+)(?:\s*,\s*(true|false))?\s*>/i);
                    if (m) { chosenMatch = m; break; }
                }
            }

            if (chosenMatch) {
                const suffix = chosenMatch[2].trim();
                const frames = Number(chosenMatch[3]);
                const goToTarget = chosenMatch[4] ? chosenMatch[4].toLowerCase() === "true" : true;
                const animName = actor.actor().name + suffix;
                scene.showCustomAttackAnimation(actor, animName, frames, goToTarget);
            }
        }
    };

    // --- Scene_Battle: spawn sprite at correct location ---
    Scene_Battle.prototype.showCustomAttackAnimation = function(battler, spriteName, frameCount, goToTarget = true, onComplete = null) {
        if (!this._spriteset) return;

        const action = battler.currentAction();
        const targets = action ? action.makeTargets() : [];
        const target = targets[0];

        const sprite = new Sprite_SkillAnimation(spriteName, frameCount);
        const battlefield = this._spriteset._battleField;
        battlefield.addChild(sprite);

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
            sprite.x = Graphics.width / 2;
            sprite.y = Graphics.height / 4;
        }

        sprite.play(() => {
            battlefield.removeChild(sprite);
            if (onComplete) onComplete();
        });
    };

    // --- Sprite class (frame-accurate) ---
    class Sprite_SkillAnimation extends Sprite {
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

            this.bitmap = ImageManager.loadBitmap("img/sv_actors/patterns/", imageName);
            this.bitmap.addLoadListener(() => {
                // Guard: if frameCount is 0 or invalid, infer frames by square frames assumption
                if (!this._frameCount || this._frameCount <= 0) {
                    if (this.bitmap.height > 0) {
                        this._frameCount = Math.max(1, Math.floor(this.bitmap.width / this.bitmap.height));
                    } else {
                        this._frameCount = 1;
                    }
                }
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

            if (this._targetSprite) {
                this.x = this._targetSprite.x;
                this.y = this._targetSprite.y;
            }

            if (!this.bitmap || !this.bitmap.isReady()) return;

            this._tick++;
            if (this._tick >= this._speed) {
                this._tick = 0;
                this._frameIndex++;
                if (this._frameIndex >= this._frameCount) {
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

    window.Sprite_SkillAnimation = Sprite_SkillAnimation;
})();
