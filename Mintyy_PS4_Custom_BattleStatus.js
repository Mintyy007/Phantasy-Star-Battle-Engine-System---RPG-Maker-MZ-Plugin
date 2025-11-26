/*:
 * @target MZ
 * @plugindesc Custom Battle Status Window showing Name, HP, MP, Action Icon, and State Icons.
 * @author Mintyyworks Rosetta
 * @url https://mintyyworks.itch.io/
 *
 * @help
 * This plugin modifies the battle status window to display:
 * - Actor Name
 * - HP: Current / Max
 * - MP: Current / Max
 * - Action Icon (changes based on the selected command)
 * - State Icons (if the actor is inflicted)
 *
 * This is included as a part of the Phantasy Star Battle Engine Project Plugin for RPG Maker MZ.
 * Author: Mintyy Works Rosetta
 *
 * The action icons are customizable via plugin parameters.
 *
 * @param Action Icons
 * @type struct<ActionIcons>
 * @default {"Attack":"76","Skill":"64","Guard":"162","Item":"176","Wait":"192"}
 */

/*~struct~ActionIcons:
 * @param Attack
 * @text Attack Icon Index
 * @type number
 * @default 76
 *
 * @param Skill
 * @text Skill Icon Index
 * @type number
 * @default 64
 *
 * @param Guard
 * @text Guard Icon Index
 * @type number
 * @default 162
 *
 * @param Item
 * @text Item Icon Index
 * @type number
 * @default 176
 *
 * @param Wait
 * @text Wait Icon Index
 * @type number
 * @default 192
 */
(() => {
    const parameters = PluginManager.parameters("Mintyy_PS4_Custom_BattleStatus");
    const actionIcons = JSON.parse(parameters["Action Icons"] || "{}");

    function getActionIcon(actionName) {
        return actionIcons[actionName] ? Number(actionIcons[actionName]) : 0;
    }

    // Extend Window_BattleStatus
    Window_BattleStatus.prototype.initialize = function(rect) {
        Window_StatusBase.prototype.initialize.call(this, rect);
        this._actorActions = {};
        this.refresh();
    };

    Window_BattleStatus.prototype.refresh = function() {
        this.contents.clear();
        this.drawAllItems();
    };

    Window_BattleStatus.prototype.drawItem = function(index) {
        const actor = this.actor(index);
        if (!actor) return;

        const rect = this.itemRect(index);
        this.drawActorName(actor, rect.x, rect.y, 120);
        this.drawText(`HP: ${actor.hp}/${actor.mhp}`, rect.x, rect.y + this.lineHeight(), 120);
        this.drawText(`MP: ${actor.mp}/${actor.mmp}`, rect.x, rect.y + this.lineHeight() * 2, 120);

        // 🔹 Draw Action Icon BELOW HP/MP
        if (this._actorActions[actor.actorId()]) {
            const iconIndex = getActionIcon(this._actorActions[actor.actorId()]);
            if (iconIndex > 0) {
                this.drawIcon(iconIndex, rect.x + 30, rect.y + this.lineHeight() * 3);
            }
        }

        // 🔹 Draw State Icons NEXT to Action Icon
        this.drawActorIcons(actor, rect.x + 70, rect.y + this.lineHeight() * 3);
    };

    Window_BattleStatus.prototype.setActorAction = function(actor, action) {
        if (actor) {
            this._actorActions[actor.actorId()] = action;
            this.refresh();
        }
    };

    function updateBattleStatusWindowAction(scene, actionName) {
        if (scene._currentActor && scene._statusWindow) {
            scene._statusWindow.setActorAction(scene._currentActor, actionName);
            scene._statusWindow.refresh(); // Ensure Refresh After Setting Action
        }
    }

    // Hook into Battle Commands
    const _Scene_Battle_commandAttack = Scene_Battle.prototype.commandAttack;
    Scene_Battle.prototype.commandAttack = function() {
        updateBattleStatusWindowAction(this, "Attack");
        _Scene_Battle_commandAttack.call(this);
    };

    const _Scene_Battle_commandSkill = Scene_Battle.prototype.commandSkill;
    Scene_Battle.prototype.commandSkill = function() {
        updateBattleStatusWindowAction(this, "Skill");
        _Scene_Battle_commandSkill.call(this);
    };

    const _Scene_Battle_commandGuard = Scene_Battle.prototype.commandGuard;
    Scene_Battle.prototype.commandGuard = function() {
        updateBattleStatusWindowAction(this, "Guard");
        _Scene_Battle_commandGuard.call(this);
    };

    const _Scene_Battle_commandItem = Scene_Battle.prototype.commandItem;
    Scene_Battle.prototype.commandItem = function() {
        updateBattleStatusWindowAction(this, "Item");
        _Scene_Battle_commandItem.call(this);
    };

    // 🔹 Ensure Action Icon Updates When Actor is Selected
    const _Scene_Battle_startActorCommandSelection = Scene_Battle.prototype.startActorCommandSelection;
    Scene_Battle.prototype.startActorCommandSelection = function() {
        if (this._statusWindow && this._currentActor) {
            this._statusWindow.setActorAction(this._currentActor, ""); // Reset before action
        }
        _Scene_Battle_startActorCommandSelection.call(this);
    };

    // 🔹 Ensure action updates correctly after selection
    const _Scene_Battle_onActorOk = Scene_Battle.prototype.onActorOk;
    Scene_Battle.prototype.onActorOk = function() {
        let actionName = "";

        if (this._actorCommandWindow.currentSymbol() === "attack") {
            actionName = "Attack";
        } else if (this._actorCommandWindow.currentSymbol() === "skill") {
            actionName = "Skill";
        } else if (this._actorCommandWindow.currentSymbol() === "guard") {
            actionName = "Guard";
        } else if (this._actorCommandWindow.currentSymbol() === "item") {
            actionName = "Item";
        }

        if (this._statusWindow && this._currentActor) {
            this._statusWindow.setActorAction(this._currentActor, actionName);
        }

        _Scene_Battle_onActorOk.call(this);
    };

})();
