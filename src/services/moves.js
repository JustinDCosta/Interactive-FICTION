// RULE 2: a move is legal only if the chosen choice leaves the scene the player is on.
//
// A pure function, so the rule can be unit-tested without a database.
//   play   = { storyId, currentSceneId }   read from the database, never from the browser
//   choice = { id, storyId, fromSceneId }  storyId = the story of the scene the choice leaves
//
// Returns null when the move is legal, otherwise the reason it is not.
export function findIllegalMoveReason(play, choice) {
    if (choice.storyId !== play.storyId) {
        return `choice ${choice.id} belongs to a different story`;
    }
    if (choice.fromSceneId !== play.currentSceneId) {
        return `choice ${choice.id} does not leave the scene you are on`;
    }
    return null;
}