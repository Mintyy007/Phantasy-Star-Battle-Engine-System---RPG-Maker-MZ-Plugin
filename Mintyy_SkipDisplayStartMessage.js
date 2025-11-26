/*:
 * @target MZ
 * @plugindesc v1.0 - Removes "enemies emerged!" messages at battle start
 * @author Mintyy Works Rosetta
 * @url https://mintyyworks.itch.io/
 *
 * @help
 * This plugin removes the battle start dialog that shows enemy names
 * (e.g. "Slime emerged!", "You were surprised!").
 *
 * It does not affect any other battle messages.
 */

(() => {
    // Override to skip displaying start messages
    BattleManager.displayStartMessages = function() {
        // Do nothing (skip the default message about enemies appearing)
    };
})();



(() => {
	var gSystemInit = Game_System.prototype.initialize;
	Game_System.prototype.initialize = function() {
		gSystemInit.call(this);
		this.fadeActorWhenVictory = false;
	}
	
	var mintyyProcessVictory = BattleManager.processVictory;
	BattleManager.processVictory = function() {
		mintyyProcessVictory.call(this);
		$gameSystem.fadeActorWhenVictory = true;
	};
	
	var mintyyStartBattle = BattleManager.startBattle;
	BattleManager.startBattle = function() {
		mintyyStartBattle.call(this);
		$gameSystem.fadeActorWhenVictory = false;
	};	
	
})();
