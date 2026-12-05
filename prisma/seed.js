// Demo content, loaded by `npm run setup`.
// Re-running it replaces these two demo stories (matched by title) and leaves
// every story you created yourself untouched.
import { prisma } from '../src/db.js';

// A complete story: every scene reachable, no dead ends, several loops, four endings.
const lighthouse = {
    title: 'The Lighthouse at Gull Point',
    summary: 'A storm, a dark lighthouse, and a ship heading for the rocks. You have one night to decide what kind of keeper you are.',
    published: true,
    start: 'shore',
    scenes: [
        {
            key: 'shore',
            title: 'The Shore Path',
            body: 'Rain comes sideways off the sea. Above you, on the black cliff, the lighthouse of Gull Point stands dark for the first time in forty years.\n\nOut past the reef, a ship\'s lights rise and fall with the swell. It is heading straight for the rocks the fishermen call the Teeth, and nobody up there is warning it.',
            choices: [
                { label: 'Run for the cliff stairs', to: 'stairs' },
                { label: 'Drag the rowing boat into the surf', to: 'boat' },
            ],
        },
        {
            key: 'stairs',
            title: 'The Cliff Stairs',
            body: 'Two hundred and twelve steps, slick with spray. Halfway up you pass the keeper\'s cottage, where a candle gutters behind the window. Higher still, the iron door of the tower bangs in the wind: open, shut, open again.',
            choices: [
                { label: 'Knock at the cottage', to: 'cottage' },
                { label: 'Make straight for the tower', to: 'tower' },
            ],
        },
        {
            key: 'cottage',
            title: 'The Keeper\'s Cottage',
            body: 'Old Marguerite is on the kitchen floor, one ankle twisted under her, a broken lamp beside her.\n\n"The wick drowned," she says through her teeth. "A pane cracked in the lamp room and the rain got in. Take the storm matches. Take the brass key, the tower door sticks. Go!"',
            choices: [
                { label: 'Take the key and the matches, and run', to: 'tower' },
                { label: 'Stay, and bind her ankle first', to: 'long_night' },
            ],
        },
        {
            key: 'tower',
            title: 'The Tower Door',
            body: 'The door gives with a shriek of rust. Inside, the spiral stair corkscrews up into darkness, and the whole tower hums like a struck bell every time a wave hits the rock below.',
            choices: [
                { label: 'Climb the spiral stair', to: 'lamp_room' },
                { label: 'Go back down for Marguerite\'s help', to: 'cottage' },
            ],
        },
        {
            key: 'lamp_room',
            title: 'The Lamp Room',
            body: 'The great lens fills the room like a frozen wave of glass. Rain drips through the cracked pane; the wick is sodden and the brass reservoir is half full of seawater.\n\nThrough the streaming windows the ship\'s lights are closer now. Much closer.',
            choices: [
                { label: 'Dry the wick with your scarf and strike a match', to: 'light_returns' },
                { label: 'Grab the signal lantern and step out onto the gallery', to: 'gallery' },
            ],
        },
        {
            key: 'gallery',
            title: 'The Gallery',
            body: 'The wind tries to peel you off the railing. From up here you can see everything: the white line of the reef, the ship\'s bow swinging, and a small figure on its deck staring up at the dead tower.',
            choices: [
                { label: 'Flash the old warning: three short, three long, three short', to: 'ship_turns' },
                { label: 'Climb back inside and try the lamp after all', to: 'lamp_room' },
            ],
        },
        {
            key: 'boat',
            title: 'The Rowing Boat',
            body: 'The surf picks the little boat up and throws it back at the beach as if it were a toy. Salt water fills your boots. Through the rain the ship\'s lights wink in and out of sight.',
            choices: [
                { label: 'Row hard toward the ship\'s lights', to: 'lost_at_sea' },
                { label: 'Turn back before the waves take you', to: 'shore' },
            ],
        },
        {
            key: 'light_returns',
            title: 'The Light Returns',
            isEnding: true,
            body: 'The match flares on the third try. The wick catches, coughs, then roars, and the lens takes that small flame and throws it twenty miles out to sea.\n\nFar below, the ship heels hard to starboard and slides past the Teeth with room to spare. In the morning its captain climbs all two hundred and twelve steps just to shake your hand.',
        },
        {
            key: 'ship_turns',
            title: 'Three Short, Three Long',
            isEnding: true,
            body: 'You flash the old signal until your arms burn. For a long moment nothing happens. Then the ship\'s horn answers, one long note, and its lights swing slowly away from the reef.\n\nThey will tell it in the harbour taverns for years: the night someone stood on the gallery with a hand lantern and talked a ship off the rocks.',
        },
        {
            key: 'lost_at_sea',
            title: 'Swallowed by the Surf',
            isEnding: true,
            body: 'The third wave lifts the boat clean out of the water. The fourth one turns it over.\n\nYou wake on the sand at dawn, coughing, alive. The lighthouse is still dark. Of the ship there is no sign at all, and nobody in Gull Point will ever say its name again.',
        },
        {
            key: 'long_night',
            title: 'Marguerite\'s Story',
            isEnding: true,
            body: 'You splint her ankle with a bread board and a torn apron. Outside, the ship\'s horn sounds once, close and frightened, and then not again.\n\nAt dawn you both see it riding at anchor in the bay, safe, its crew waving at the dark tower. "Forty years," Marguerite says, "and the one night the light fails, the sea decides to be kind."',
        },
    ],
};

// A deliberately broken draft, to demonstrate rule 3 in seconds:
// "The Attic" cannot be reached and "The Workbench" is a dead end.
const brokenDraft = {
    title: 'The Clockwork Cellar (unfinished draft)',
    summary: 'A draft with mistakes on purpose: try to publish it and read the report.',
    published: false,
    start: 'cellar',
    scenes: [
        {
            key: 'cellar',
            title: 'The Cellar',
            body: 'It is dark. Somewhere behind the wall, gears are turning.',
            choices: [
                { label: 'Light a match', to: 'workbench' },
                { label: 'Feel the wall', to: 'door' },
            ],
        },
        {
            key: 'workbench',
            title: 'The Workbench',
            body: 'The match shows a workbench covered in tiny brass teeth. (No choices yet, and not an ending: a dead end.)',
        },
        {
            key: 'door',
            title: 'The Door',
            isEnding: true,
            body: 'Your fingers find a handle shaped like a key. It turns.',
        },
        {
            key: 'attic',
            title: 'The Attic',
            isEnding: true,
            body: 'Dust, and a clock with no hands. (No choice leads here: unreachable.)',
        },
    ],
};

async function seedStory(definition) {
    await prisma.story.deleteMany({ where: { title: definition.title } });

    const story = await prisma.story.create({
        data: { title: definition.title, summary: definition.summary },
    });

    const idByKey = {};
    for (const scene of definition.scenes) {
        const created = await prisma.scene.create({
            data: { storyId: story.id, title: scene.title, body: scene.body, isEnding: scene.isEnding ?? false },
        });
        idByKey[scene.key] = created.id;
    }

    for (const scene of definition.scenes) {
        for (const choice of scene.choices ?? []) {
            await prisma.choice.create({
                data: { label: choice.label, fromSceneId: idByKey[scene.key], toSceneId: idByKey[choice.to] },
            });
        }
    }

    await prisma.story.update({
        where: { id: story.id },
        data: { startSceneId: idByKey[definition.start], published: definition.published },
    });
    console.log(`Seeded "${definition.title}" (${definition.published ? 'published' : 'draft'}).`);
}

await seedStory(lighthouse);
await seedStory(brokenDraft);
await prisma.$disconnect();