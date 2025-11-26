/*:
 * @target MZ
 * @plugindesc Displays the Actor Command Window horizontally with icons instead of text. (Tech vs Skill differentiation for STYPE icons) - Drop-in replacement. Defaults unmapped STYPE to NO ICON. 
 * @author Mintyy Works Rosetta
 * @url https://mintyyworks.itch.io/
 * @help
 *
 * This is the drop-in replacement for Mintyy_PS4CompleteUI that
 * differentiates skill types (Tech vs Skill etc.) and maps icons
 * by the skill type name from the database (Types -> Skill Types).
 *
 * If a skill type name is not mapped in the plugin parameters it will
 * not render an icon (you selected default = NONE).
 *
 * Plugin Parameters:
 * - Command Icons: a struct containing numeric icon indexes keyed by name.
 *   Example keys: Attack, Tech, Skill, Guard, Item, etc.
 *
 * IMPORTANT: Skill Type names are taken literally from your database:
 * $dataSystem.skillTypes[stypeId]
 *
 * Put the exact names you use in the plugin parameters if you want icons
 * to show for them. If not present, no icon will be drawn for that skill type.
 *
 * @param Command Icons
 * @type struct<CommandIcons>
 * @default {"Attack":"76","Skill":"64","Guard":"162","Item":"176","Tech":"13"}
 */

/*~struct~CommandIcons:
 * @param Attack
 * @text Attack Icon Index
 * @type number
 * @default 76
 *
 * @param Tech
 * @text Tech Icon Index
 * @type number
 * @default 13
 *
 * @param Skill
 * @text Skill Icon Index
 * @type number
 * @default 14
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
 */

(() => {
    const PLUGIN_NAME = "Mintyy_PS4CompleteUI";
    const parameters = PluginManager.parameters(PLUGIN_NAME);
    // Parse the struct parameter (this is a JSON string representing the struct)
    const iconData = JSON.parse(parameters["Command Icons"] || "{}");

    // Helper: read a numeric icon index for a given key (literal name), or return undefined if not present
    function readIconIndexForName(name) {
        if (!name) return undefined;
        // iconData values are strings; convert to Number if present
        const val = iconData[name];
        if (val === undefined || val === null || String(val).trim() === "") return undefined;
        const n = Number(val);
        return Number.isFinite(n) && n > 0 ? n : undefined;
    }

    // Original class extension to draw actor commands horizontally
    class Window_ActorCommand_Horizontal extends Window_ActorCommand {
        constructor(rect) {
            super(rect);
        }

        maxCols() {
            return this._list ? this._list.length : 4; // Default to 4 if list is not ready
        }

        itemWidth() {
            return ImageManager.iconWidth + 24;
        }

        itemHeight() {
            return ImageManager.iconHeight + 16;
        }

        windowWidth() {
            return 300;
        }
        
        windowHeight() {
            return this.itemHeight() + this.padding * 2;
        }
        
        updateCursor() {
            if (this.index() >= 0) {
                const rect = this.itemRect(this.index());
                this.setCursorRect(rect.x, rect.y, rect.width, rect.height);
            } else {
                this.setCursorRect(0, 0, 0, 0);
            }
        }

        refresh() {
            this.width = this.windowWidth();
            this.height = this.windowHeight();
            this.updatePadding();
            this.createContents();
            this.updateCursor();
            super.refresh();
        }
        
        drawItem(index) {
            const rect = this.itemRect(index);
            this.changePaintOpacity(this.isCommandEnabled(index));
            const command = this._list[index];
            if (command) {
                // Determine icon index:
                // - If command is a skill command and carries the skill-type id in ext -> use skill type name mapping
                // - Otherwise map by command.symbol (Attack, Guard, Item, etc.)
                let iconIndex = 0;

                if (command.symbol === "skill" && command.ext !== undefined && $dataSystem && $dataSystem.skillTypes) {
                    const stypeId = command.ext;
                    const stypeName = $dataSystem.skillTypes[stypeId];
                    // Strict mapping: only draw if explicit mapping exists (user chose default NONE)
                    const fromSkillType = readIconIndexForName(stypeName);
                    if (fromSkillType !== undefined) {
                        iconIndex = fromSkillType;
                    } else {
                        // No mapping for that skill type -> per choice C, draw nothing (iconIndex stays 0)
                        iconIndex = 0;
                    }
                } else {
                    // Non-skill commands: map by the capitalized symbol name (e.g., "attack" -> "Attack")
                    const symbolName = command.symbol ? (command.symbol.charAt(0).toUpperCase() + command.symbol.slice(1)) : "";
                    const bySymbol = readIconIndexForName(symbolName);
                    if (bySymbol !== undefined) {
                        iconIndex = bySymbol;
                    } else {
                        // No mapping found -> per choice C, do not draw
                        iconIndex = 0;
                    }
                }

                if (iconIndex > 0) {
                    const iconX = Math.floor(rect.x + (rect.width - ImageManager.iconWidth) / 2);
                    const iconY = Math.floor(rect.y + (rect.height - ImageManager.iconHeight) / 2);
                    
                    // Clear cell area (prevents clipped artifacts) and draw icon
                    this.contents.clearRect(rect.x, rect.y, rect.width, rect.height);
                    this.drawIcon(iconIndex, iconX, iconY);
                }
            }
            this.changePaintOpacity(true);
        }
    }

    // Replace createActorCommandWindow to use our Horizontal window class (keeps positioning & handlers)
    const _Scene_Battle_createActorCommandWindow = Scene_Battle.prototype.createActorCommandWindow;
    Scene_Battle.prototype.createActorCommandWindow = function() {
        const rect = this.actorCommandWindowRect();
        this._actorCommandWindow = new Window_ActorCommand_Horizontal(rect);
        // Positioning preserved from original plugin
        this._actorCommandWindow.x = 0;
        // Y positioning relative to status window (keeps previous behavior)
        if (this._statusWindow) {
            this._actorCommandWindow.y = this._statusWindow.y - 90;
        } else {
            this._actorCommandWindow.y = rect.y;
        }
        this._actorCommandWindow.width = Graphics.width / 2 - 100;
        this._actorCommandWindow.setHandler("attack", this.commandAttack.bind(this));
        this._actorCommandWindow.setHandler("skill", this.commandSkill.bind(this));
        this._actorCommandWindow.setHandler("guard", this.commandGuard.bind(this));
        this._actorCommandWindow.setHandler("item", this.commandItem.bind(this));
        this._actorCommandWindow.setHandler("cancel", this.selectPreviousCommand.bind(this));
        this.addWindow(this._actorCommandWindow);
    };

    // Override addSkillCommands so each skill type becomes its own command entry but still uses "skill" symbol.
    // We pass the stypeId in ext, so drawItem can distinguish Tech vs Skill by looking up $dataSystem.skillTypes[stypeId].
    const _Window_ActorCommand_addSkillCommands = Window_ActorCommand.prototype.addSkillCommands;
    Window_ActorCommand.prototype.addSkillCommands = function() {
        if (!this._actor) {
            return;
        }
        const skillTypes = this._actor.skillTypes(); // array of stypeIds
        // For each stype, add a command whose name is the skill type name and ext is stypeId
        for (let i = 0; i < skillTypes.length; i++) {
            const stypeId = skillTypes[i];
            const stypeName = ($dataSystem && $dataSystem.skillTypes && $dataSystem.skillTypes[stypeId]) ? $dataSystem.skillTypes[stypeId] : "Skill";
            // Important: symbol remains "skill" so RPG Maker handles it as skill; ext carries the stypeId for icon mapping
            this.addCommand(stypeName, "skill", true, stypeId);
        }
    };

    // Keep the plugin registered under original name in PluginManager -- no change needed
})();
