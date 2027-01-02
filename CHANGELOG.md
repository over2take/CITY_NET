# Changelog

All notable changes to CITY_NET are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [2.1.0] - In progress

### Added

- **NEIGHBORHOODS in CITY_GENERATOR.** On the STREETS page, for METROPOLIS: each part of the city gets streets and buildings that run their own way,
  with a wide street between two of them. FEW makes large ones, MANY small ones, and it starts on NORMAL. OFF makes the city a seed made before, to
  the last building. An area without room for two neighborhoods is made as with OFF, and the page says so and how large it needs to be. OVERPASSES
  works with them too. Cities already on a map or saved don't change.
- **Ramps in CITY_GENERATOR.** A city with NEIGHBORHOODS now gets its highway: it follows the wide streets from edge to edge, bends with them, and is the
  bridge where it crosses a river. And its ramps are no longer all alike. A cog beside OVERPASSES on the STREETS page has a tick for each shape, with a picture:
  DIAMOND, TWO LOOPS, CLOVERLEAF, NEAR SIDE and TRUMPET. All five are ticked to start. The city gets as many as there is room for, usually one to three, at the
  widest streets first, and the blocks are planned around them. RESULT lists the highway and every shape you ticked, with a LOCATE for each, or says why
  there is none. If nothing you ticked fits, the highway gets no ramps. The same seed, area and settings still make the same city, and with NEIGHBORHOODS
  off and only DIAMOND ticked it is the city that seed made before, to the last building. Not every city has room for a highway, above all around a lake or on
  a coast. What was made can be changed in DRAW_ROADS like anything drawn by hand.
- **Something inside the loops of the ramps.** Where the ramps of a new city's highway go around in a loop, the ground inside is no longer bare. It gets trees, a works
  yard (stacked concrete pipes, gravel, a digger, cable spools, barriers) or a storage yard (stacked containers, crates, barrels). They take turns by the seed, so
  a cloverleaf has all three. They are in the color of the buildings around them, theme or district, and can be moved, changed or deleted like any
  structure, each yard as one. RESULT lists them with a LOCATE. The rest of the city is the same as without them.
- **A new city goes around the highways you drew.** Draw a highway or an overpass with DRAW_ROADS, then generate a METROPOLIS city over it. It stays where it is:
  streets run below it, nothing is built under it, and where it comes down inside the city it goes on into a street. A highway gets ramps in the shapes ticked at
  OVERPASSES, and the city plans no highway of its own. RESULT lists it as "Overpasses that were here". REGENERATE keeps what you drew and makes the rest again,
  where before it took your roads above the street away as well. That goes for all drawn from this version on. A shape of ramps you put on it by hand stays too, and
  the city's own ramps go elsewhere. With nothing drawn, a seed makes the city it always made. The older layouts work as before.
- **Overpasses that cross join up, or go over.** HEIGHT decides. Two at the same height meet in a junction up in the air: the walls open
  and go around rounded corners, the lines stop, and cars turn from one onto the other. That goes for one that ends at the side of
  another and for two that cross, straight, bent or at a slant. At different heights one goes over, on legs that stay off the lower one,
  and needs 5 of room. If there is less, the page says so while you draw, with the HEIGHT that goes over and the one that joins, and
  nothing is built until it fits. Two already on a map that cross at the same height stay as they are, and LEGACY ones join nothing.
- **Overpasses curve.** Draw one around a bend with DRAW_ROADS and it is one smooth road with the look of the new city generator: walls,
  lane lines, lamps and legs that follow the bend, and traffic that keeps to its lanes. The new LOOK under OVERPASS picks 2.0, which it
  starts on, or LEGACY for the tiles and round pillars of before. In 2.0 what you see while drawing is the very road you get, a hand's shake
  is smoothed out, and RAMP_LENGTH starts at 50. From 5 wide it has walls and lamps, from 8.5 four lanes. Overpasses already on a map stay
  as they are.
- **Cars pass each other on raised roads.** On highways and overpasses with two lanes each way, a car stuck behind a slower one moves to the inside
  lane, passes it, and moves back to the right when there is room. A car changes lanes smoothly and gives way to whoever comes up beside it. Cars
  that wait at the end of a ramp now stand clear of the traffic going by.
- **STREET or HIGHWAY.** When you draw an OVERPASS with the look of 2.0, THIS ROAD IS A picks what it is. A STREET joins other streets flat, as
  before. Nothing joins a HIGHWAY flat: a road that ends at one splits into two one-way ramps, one on and one off, which run in along its side, and
  the cars use them. A road that crosses a highway at the same HEIGHT climbs over it by itself and comes back down. The ramps slope where the two
  roads are at different heights. While you draw, the panel says what the road will do, or what to change where there is no room. It starts on
  STREET and stays on what you last picked. Overpasses already on a map stay as they are, and METROPOLIS's highway counts as a HIGHWAY.
- **Make a highway longer.** With HIGHWAY picked in DRAW_ROADS, a dot shows at each end that can go on. Draw on from a dot and it is one highway: one smooth
  road at the same height and width, with no gap where the two meet. Its ramps, its name and all you wrote about it stay. Draw from the dot of one to
  the dot of another, and the two become one. A line that ends within 12 of a dot goes on from it by itself. One UNDO makes it as it was.
- **Overpasses meet the street they come down on.** Draw an overpass to the side of a street and it stops at the sidewalk, with a proper junction there: rounded
  corners, no curb in the way, and cars that turn from one onto the other. Before, only the end of a street joined, and beside one the overpass lay on top of it.
  It works for streets drawn by hand and those of a new city, straight or at a slant. An overpass that already lies on a street has to be drawn again.
- **DRAW_ROADS stays open.** After GENERATE_FROM_DRAWINGS you stay on the page and can draw the next road right away, until you press its X. It has an UNDO
  button now: with lines drawn it takes back the last line, and with none it undoes the last saved change. Going from ROAD to OVERPASS no longer
  takes the view back to the middle of the map.
- **ITS RAMPS.** Where a road ends at a highway you now pick what it gets. NEAR SIDE, which it starts on, is a ramp on and a ramp off for the side the
  road comes to. ALL WAYS adds a bridge over the highway, a ramp around to the far side and a loop back up, so cars can go on and off both ways. It needs
  about four times the room. AUTO picks for you: ALL WAYS where it fits, or else NEAR SIDE, at the closest place with room, and it says which. It can
  move the end of your road a little along the highway. The choice shows once there is a highway on the map or you draw one.
- **RAMPS TO THE STREET.** Where a highway passes over a street, DRAW_ROADS now shows a ring on the map. Click it and pick what goes there: DIAMOND, TWO
  LOOPS or CLOVERLEAF, or NEAR SIDE and TRUMPET where the street ends at the highway. Two highways that cross can have a CLOVERLEAF. Or pick the shape
  first and click where it goes. You see the ramps, the lanes and the street as they will be before anything is built. AUTO takes the most that fits
  without touching a building or another street. Buildings in the way light up, streets in the way are cut back, and GENERATE_FROM_DRAWINGS asks before
  anything goes. Click a ring again to MOVE or REMOVE the whole shape. One UNDO takes it all back, buildings included. Ramps need a
  long highway: while you draw one the page says how much longer it has to be, and a shape there is no room for is drawn on the map in the warning color, with
  how far the highway has to go. Ramps join a street you drew by hand as cleanly as one from the generator. A crossing starts with NONE, so
  nothing changes on your map until you ask. Cars use the new ramps, one way each.
- **Ramps go anywhere on the map.** RAMPS TO THE STREET no longer needs roads to be there first. Pick a shape and it follows the pointer: click, and it stands there
  with a highway and a street of its own, as long as its ramps need. Turn it with R (SHIFT and R turns it back) or with TURNED. A CLOVERLEAF can pass over
  a street or over a second highway. It is as high as HEIGHT says and as wide as ROAD_THICKNESS, or 9 where that is less than a highway needs. A road that
  ends close by and points its way is joined to it by itself, and the page says so. The other ends show a dot, where you can draw on at any time: a highway in
  OVERPASS, a street in ROAD. Buildings in the way light up, and GENERATE_FROM_DRAWINGS asks before they go. Click its ring to turn it, change its
  shape, MOVE it or REMOVE it with its roads, and one UNDO takes that back. Once you draw its highway longer that stays, and MOVE and REMOVE take only the ramps.

### Fixed

- **Drawing roads no longer lags.** With a city on the map, each step of the mouse remade the whole page, every line drawn before it, and at times all the streets
  and sidewalks. Now the line follows your hand, the road behind it catches up as fast as your computer can, and the streets change once you let go.
- **The page no longer goes black** when you start an overpass or a highway on the side of a street.
- **Large cities are made faster.** The plan of a METROPOLIS of 1400 by 1400 with NEIGHBORHOODS takes about a third of the time, and all the bridges, overpasses
  and ramps of a new city are saved at once. Before, the whole map was fetched and drawn again after each one. The cities themselves are the same.

### Under the hood

- **Neighborhoods, the plan.** The first part of streets that lean in METROPOLIS: where a city is cut into neighborhoods, each with a wide street
  around it, and which way the streets of each will run. A river always divides two, and the main street crosses it where it meets the banks most
  squarely. The generator doesn't use it yet, so every city is made as before.
- **Neighborhoods, their streets.** Each neighborhood gets streets that run its own way. They meet the wide streets around it at crossings,
  stop at their own bank of a river, and leave no dead ends. The main street now goes where its bridge fits. Blocks are larger in the middle of
  the city. Nothing is raised over a street that leans yet, and nothing in the app turns neighborhoods on, so every city is made as before.
- **Neighborhoods, their buildings.** Buildings, alleys, courts, garages and parking stand the way the streets around them run, with a row along
  both sides of every wide street and smaller ones in the corners. The generator builds each neighborhood with the same steps as any other city:
  turned until its streets are straight, built, and turned back. They also go around whatever is on the map already. Still nothing in the app turns
  neighborhoods on, and every other city comes out exactly as before.

---

## [2.0.1] - 2027-01-01

A security fix for every server, and smoother first installs.

### Security

- **Someone with your link could freeze the server.** A flaw in `ws`, the package under the live connection, let anyone who could reach a server stall it without signing in ([GHSA-25qv-j4h4-x525](https://github.com/advisories/GHSA-25qv-j4h4-x525)). They couldn't read or change anything. Updated to 8.23.4, which fixes it.

### Fixed

- **The Windows setup no longer says CITY_NET IS RUNNING when it isn't.** If Docker couldn't build or start it, `setup.bat` showed the error and then announced success and an address that didn't open. It now says CITY_NET DID NOT START and what to do, and a manual install is checked the same way at each step. The Mac and Linux setup already stopped there; now it says why.
- **A download cut off during the install is tried again.** The server's database package fetches a file from GitHub while Docker builds, and one dropped connection ended the whole install.
- INSTALL.md: the password shows stars on Windows, the first build can sit on one line for a while, and what to do when the setup stops.

---

## [2.0.0] - 2027-01-01

Make any game with the System Builder, and a new city generator. RELEASE_NOTES.md has the short version.

### Fixed

- **Signs no longer flicker from far away.** Zoomed out over a large city, a sign and the box or wall behind it showed through each other in stripes and
  dots, and changed with every move of the camera. Now a sign stays whole from as far out as the zoom goes.
- **A token no longer takes a bridge from a new city.** With CITY_GENERATOR's METROPOLIS, a player's or an NPC's token standing where a bridge or a
  street would go counted as a building there, and the city was made without it. Streets and bridges now go where
  they should. A building already there is still kept clear of.
- **A formula that reads hit points reads the character's own.** In a game made in the System Builder, a roll, bonus or penalty worked out from
  hit points, such as "2 less while hurt" or "+1 for every 10 lost", read 0 at the table, so it was always or never on. It now reads the health
  of the token, a player's or an NPC's. TRY IT already had it right.
- **Points a pick gives are asked for in every game.** In a game made in the System Builder without levels, an option or feature with an INCREASE
  gave its points and nothing on the sheet said so or let the player spend them. Now they are asked for under the pick, on CHOICES and while
  making a character. Spent ones can be taken back while making it, and after that by the GM.
- **Any weapon's HIT answers an attack.** With an ⚔ ATTACK picked on the map in a game made in the System Builder, only a HIT of one d20
  counted. One of 2d6, 1d100 or a handful of d10s rolled, but said neither HIT nor MISS, and its damage didn't go to the target. Now any HIT does.
- **A shop sells what the game says it does.** In a game made in the System Builder with the app's cyberware or vehicles switched off, items SOLD AT the Ripperdoc or the Garage had nowhere to be bought: no building could be one, and nothing said so. Now a shop is there as long as something of the game's own is sold at it, unless the GM turned that shop off.
- **A shop opens on a shelf with something on it.** An Armorer or a Clinic selling only a game's own items opened on the app's empty shelf and said 0 LINES, with the stock one tab over.
- **A hit that comes to nothing can be applied.** In a game whose health isn't one pool of hit points, a hit waiting under CONFIRM that came to 0 was refused with "An amount above 0" and stayed waiting. Now it is applied, and the log says it took 0.
- **No health bars in a game with no health.** In a game made in the System Builder with NO HEALTH picked in SETUP, every token still had a full health bar over it, and the stream overlay a heart monitor. Neither shows there now, nor TOKEN_HEALTH_BARS on the GAME tab, nor
  hit points on MY_CHARACTERS' cards. A token's conditions still show, as they are its harm.
- **A new player is asked to make a character in every game.** In a game made in the System Builder, NEW_CHARACTER.EXE never opened by itself, and its buttons didn't blink, when a worked-out number wasn't on the sheet: a formula the GM took off it, what a character can
  carry, or a rank worth something from the start. The player got a blank sheet instead. Those numbers no longer count as something written on it.
- **A Cyberpunk RED death save that equals BODY is death.** The built-in sheet let you live on a total equal to your BODY. You have to roll under it, and the sheet now says so.
- **A bonus that reads a skill's rank keeps up with it.** In a game made in the System Builder, a feature, item or condition whose amount reads a skill picked by rank ("2 more damage at LEVEL 2") was one change behind: the rank went up, and the bonus only at the next change. Now both change together.
- **The ? beside a weapon's numbers says its names whole.** Where one name begins with another, like Aim and Aim, more, the ? ran them together.
- **ADVANTAGE on a roll with a second kind of die.** In a game made in the System Builder, a change that keeps the highest or lowest die chose among all the dice, so 1d20 + 1d4 with ADVANTAGE could leave the d4 out. Now it chooses among the first kind of
  dice, and the rest are added.
- **High health is no longer cut off on the sheet.** Three digits a side, like 162/162, ran past the edge of the window beside the health bar.
- **A stat with a rank had no ROLL.** In a game made in the System Builder, a skill or save whose rank is picked by name (NOT TRAINED, PROFICIENT) had no ROLL on the sheet, on STATS or ACTIONS, nor from its token, and wasn't among the stats a feature's roll could be for. It has all four now, with its rank counted. A token's quick rolls in such a game are called by their stat too, not all by the roll they share, and a group of more than six is a list to pick from.
- **An NPC tier's ranks count.** In a game with ranks, a skill or save set on a tier (NPCS page) did nothing on the NPC made from it. Now the number is its rank, 0 for the first in the list, as it is on the test character.
- **Large games are quick again.** In a game with hundreds of items or options, each change on a character's sheet could take the server several seconds, and nobody else's worked meanwhile. One with 440 items took 7 seconds, and now takes a few hundredths of one. An uploaded sheet is worked out once, where it was once for every box on it. A large game's exported file installs again: over about 290 KB it was refused as too large. Nothing on any sheet comes out different.
- **Private messages are private on the server too.** It never checked who was asking, so a player who knew how could have read other people's messages, or sent one as somebody else. Now only the two people a conversation is between and the GM can read it, and a message is sent as whoever sent it.
- **Chat times are right.** Private messages showed the wrong time where the server isn't on UTC, and the global chat showed the server's time. Both now show yours. Messages sent in the same second stay in order, and lines no longer break in the middle of a word.
- **A big city's streets save quickly.** They were saved one road at a time, so on a slow disk METROPOLIS could look stuck at SAVE ROADS for minutes. Now they are saved together, all of them or none.
- **Trees planted by hand are green.** They were drawn purple, as a place somebody has written about is. The ones already on your map are green now too, and no longer listed under DEFINED_STRUCTURES.
- **Pop-up headings can be read on a computer set to light mode.** They were near black on black. The app now looks the same whichever mode the computer is in.
- **ENEMY VEHICLES is back in CHARACTER_CONTROLS** for the GM, in games with vehicles.
- **An NPC dragged from NPC_LIBRARY onto a battle map is placed there.** Nothing happened before.
- **Room for a feature's modifiers.** In a smaller window, the boxes for what a MODIFIER changes and by how much were a few letters wide. The amount now goes on a line of its own.
- **Critical hits are checked in every game.** The builder didn't point out a mistake in CRITICAL HITS where the game had no CHOICES lists and no items. It does now.
- **Boxes on the STATS tab with long names or ranks can be read.** A bonus no longer lies over a long name such as Constitution, a rank to pick is shown in full, and a rank a feature raised says its name (PROFICIENT) rather than a number. On the
  CHARACTER tab, a feature that raises many stats keeps its line inside its card.
- **A bonus can read what a character is wearing or carrying.** In the System Builder, a feature or condition whose amount named a worn item's column or what is carried, such as "+10 speed with no armor on", always read 0 there and nothing said so. It now
  follows what is worn, as formulas already did.
- **A stat's modifier is found however its formula is written.** A roll adding @this_mod or @tie_mod only found one that goes through a table, such as `mod(@str)`, and quietly added 0 for one worked out, such as `floor((@str - 10) / 2)`. With no
  table one, it now takes the formula named after the stat, `str_mod` for `str`, as long as it reads that stat alone.
- **An NPC's picture reaches everyone's map at once.** Putting a sheet on a token, taking it off, and turning SHADOW on or off waited for something else on the map to change, so players could go on being sent a face the GM had just hidden.
- **A battle map no longer holds up the page while its picture loads.** With a large picture or a slow connection, nothing you clicked was answered until it was there. Now the map says LOADING THE MAP… and the rest goes on.
- **A battle map whose picture can't be loaded no longer leaves the page blank.** The map says so, with TRY AGAIN, and you can still use the page or leave the map. The same goes for animated maps.
- **A token pressed the moment the mouse reaches it is picked up.** Now and then, more often on a slow computer, the press went past the token and dragged the map instead.
- **Dragging the map past a token no longer moves the token.** If the mouse was over one while the map was being dragged, that token could shift a little, for everyone.
- **A long name no longer pushes the × off a window.** At TEXT SIZE 150% in a wide font, a player's sheet could lose –, × and its open-in-new-tab button past its edge. The name now goes on to a second line.
- **The NPC library shows a new picture at once**, instead of the next time it is opened.
- **The next amount typed in the HP box is kept.** Typed while the last DAMAGE or HEAL was still on its way, it was wiped, and the button then did nothing. An amount the server refused is back in the box.
- **All the sidebar buttons can be reached in a low window.** In one about 600 high, QUICK_ACCESS sat behind TERMINATE_SESSION.
- **◎ in QUICK_ACCESS goes to where a token is now**, after it was dragged somewhere else. It went to where the token had been when the page was opened or the map last changed.
- **A saved city keeps its battle maps.** The battle maps of its buildings, with their floors and start positions, now come back when you LOAD it. Before, they stayed on the server for whichever building had the same
  number, so they could show up in another city, or in a new one after CLEAR_MAP. Cities you saved before the update keep the battle maps they have. A player's token left inside a building also no longer turns up in
  a building of the next city: it comes back out onto the city map.
- **Sliders on the GM's dashboard no longer stick out past its edge,** and the red buttons can be read while the mouse is on them.
- **UNDO no longer crashes the server.** Pressing it after a player's token had left a battle map stopped the server until it was restarted. A token the GM removes can now be put back with UNDO, on the battle map and level it
  was on. One that a player removes, or that goes when the GM enters a battle map, no longer gets in front of the GM's own last change.
- **UNDO no longer gets stuck.** After hiding a building, or making, changing or deleting a custom die, it refused every time and nothing older could be undone. Hiding and showing can now be undone, dice are left out of it, and
  anything it can't read is said once and skipped.
- **UNDO no longer reaches into another map.** After loading a map, it could still take back a step of the one before and delete buildings from the one just loaded. It now starts over with every LOAD and NEW_MAP.
- **REGENERATE on a big city can be undone.** Past roughly 2,500 buildings and parts it was "too large to undo". That now starts at about 19,000, and the same goes for deleting many buildings at once.
- **UNDO puts back everything about an edit.** A building's sidewalk, signage and armor class stayed as edited, and a deleted sign came back without its font.
- **Loading another map closes what was open for the old one.** A building's or bridge's window, its shop and an unfinished edit stayed open, and saving there could change a different building in the new city. They now close, on a battle map everyone comes back to the city, and the map and the city tools wait until the new one is there. Character sheets, chat and dice stay open and keep working.
- **A LOAD or NEW_MAP that fails says so.** With the connection lost it only grayed the buttons for a moment. And a map just loaded or emptied is no longer sometimes taken for one with unsaved changes.
- **Many signs no longer slow the map to a crawl.** Each sign had a picture of its own, drawn again on every frame. All of them now share one picture and go to the screen together. In a 642 × 671 city at the highest SIGN_DENSITY that
  went from 2 frames a second to 144 on the same computer.
- **Cars stay where they are when the map changes.** Adding or removing one road made every car on the map start over. Those on the other streets now drive on.
- **The far side of a big city is no longer cut off when you zoom out.** The map stopped 2,000 units from the camera, straight through whatever stood there: towers lost their feet and the ground behind them was gone.
- **The ground grid no longer ends.** It was a square around the middle of the map, gone 750 units from the camera. It now goes with the camera, its lines staying put on the ground. From high up the small lines go before they run together, and a stronger line every 100 carries on. Map exports center it on the city too.
- **A stretched structure keeps its shape.** Parts of an ARCHITECTURE 2.0 design that are turned or lie down, such as a pipe, now stretch with it the way the preview shows, and the size it says it has is the size it takes.
- **Low structures in the water show.** Water was drawn over anything under about 10 feet tall that stood in it, such as a pier placed by hand, so it looked sunk, more so from far out. It now stays on top.
- **No full-size block is left empty by accident.** In METROPOLIS about 1 block in 100 was meant for one large complex, and when a single part of it came too close to a street or the water, the whole block stayed bare. Such
  a block is now built up in lots like the ones around it, inside areas you drew by hand too. So is a large block that got one small building in the middle of nothing: it stays, with others around it. The same seed gives the same streets; saved cities stay as they are.
- **Small cities are tidier by the water.** In METROPOLIS a short piece of the riverside road could loop off the boulevard and right back, with no land inside it, only bumps and extra curbs. It is now one road. This
  mostly showed in small cities, and in some large ones.
- **A narrow river gets a bridge too.** A small METROPOLIS city with a river almost never had one, because a bridge had to be at least 20 long. Where nothing else crosses, there is now a short one if it fits.
  Beside every bridge the water comes right up to the bank, so a river no longer pinches in there.
- **REGENERATE and straight bridges.** A straight bridge or overpass counted as being where one of its ends is. At the edge of the area it could stay behind when the city was made again, or one of the city next door could go. It now goes by its middle.
- **No more spikes where a very wide road runs into a narrow one.** A road much wider than the usual 10 that led into a short, narrower street shot two points of asphalt past the next crossing. It now narrows within that street.
- **An overpass no longer stands on itself.** One drawn so that it crosses over its own ramp put pillars down through the road below. That applies to the ones on your maps too, as soon as you update.
- **Campuses keep clear of an overpass.** They went for the blocks beside its ramps first, where they never fit, so a city with an overpass often got none. They now go to the next best blocks.
- **A battle map's picture stays while something still uses it.** Deleting a building also deleted the pictures of its battle maps, even when another building used the same one, which then showed nothing.
- **MAP SCALE in BATTLE ADMIN is what the ruler goes by.** A level nobody had set a scale for said 5, while the ruler measured it by the first level's scale.
- **A player's edit form opens in front.** When the GM approved an edit, the form opened behind the building's window and had to be dug out. It now opens on top.
- **KICK_EDITOR makes the player a player again.** Their page kept the GM's buttons, none of which worked, and they couldn't ask to edit again without a reload.
- **An edit request for something that is gone can only be denied.** Approving it gave the player rights with no form to finish, so nobody else could ask. The request now says NO LONGER ON THE MAP.
- **An approved edit always opens its form.** A player who had been a temporary admin and closed the dashboard could be approved later and see nothing open.
- **Tokens stand on bridges and overpasses.** A token on the city map stayed down at street level, so on a bridge it ended up under the road. Now it stands on the road above its spot, on every screen:
  up a ramp, along the top, on a bridge's sidewalk, and on the higher road where two cross. It works on any width, and on the maps and bridges you already have, since the height comes from where the token
  stands. A dragged token lands on the road under the pointer, and so do a player's own token, a new enemy or friendly, and an NPC dropped from NPC_LIBRARY.EXE. The ◎ in QUICK_ACCESS finds it up there.
  There is no "under": a token crossing below a road goes over it.
- **Saving a token's form no longer lifts it.** Each UPDATE_ENEMY_DATA or UPDATE_FRIENDLY_NPC saved the token a little higher than it was, so one edited often ended up floating.
- **A click on a token no longer nudges it.** A mouse that slipped a few pixels during the click moved the token on that screen only, until the map was loaded again.
- **A METROPOLIS city fits inside an area you draw by hand.** With DRAW_AREA, every street just stopped at your line, so the edge of the city was one dead end after another, and some buildings stood past it. A street now runs
  along the edge in long straight stretches, the others join it, and rivers, coasts, lakes and water you drew yourself get their road inside the line. The city's own river or lake ends at the line too, where it
  used to run on past it; only the open sea does. An area under about 40 across is too small for a street along the edge and is cut off at the line as before.
- **An area drawn with a line that crosses itself is one area.** The part you went around twice used to be left out: METROPOLIS cleared nothing there and built nothing. It now takes in everything the line goes around.
- **Streets near water run straight.** In METROPOLIS cities, a street that came to a river, coast or lake was tilted along its whole length to meet the road there, so blocks came out crooked and lost buildings. Now only
  its end meets that road. River, coast and lake cities get about a tenth more floor space, and far more alleys. The same seed gives a different layout near its water; saved cities stay as they are.
- **No bridge that only cuts off the tip of a lake.** Where the way around the water is hardly longer, the road along it is enough.
- **A METROPOLIS city fits around water you draw by hand.** The road along it copied every shake of the hand, streets and sidewalks ran out over the water, and some ended in nothing. The road now follows
  the bank in long straight stretches with clean bends, and nothing hangs over the edge. What you drew stays exactly as you drew it. A lake can overlap another, reach past the area, or go around an island:
  an island with room on it gets streets and buildings of its own. A pond up to about 28 across has no road around it, and the street beside it runs straight past.
- **Water drawn with a line that crosses itself fills in every part it goes around.** Half of a figure eight used to stay empty. A ring drawn in one go keeps the land in its middle.
- **New bridges and overpasses go around the buildings already on the map.** Generating a METROPOLIS city over an
  older one could now and then run a bridge through a building that stood at an angle. The check now follows how each
  building is turned. Cities made on empty ground come out exactly as before.
- **Bridges are solid from every side.** Turn the camera and the same bridge went from solid to see-through, with the water, or the street below, showing through it. It is now always solid, on every map. A street under water you drew yourself used to vanish from some sides, and now always shows through the water.
- **The ADMIN panel fits the window.** In a window under about 810 pixels tall, a laptop's for example, the panel ran off the bottom of the screen, and with it CITY_GENERATOR's own GENERATE_CITY_GRID and REGENERATE. It now always ends above the bottom, at every TEXT SIZE, and scrolls inside.
- **REGENERATE no longer says it's keeping structures you never named.** It counted the trunks of the city's own trees as named by you ("4 named structures will be kept"). They go with the rest, and a park reaching in from outside the area no longer leaves bare trunks behind.
- **Generating a METROPOLIS lake city can no longer freeze the page.** With a few rare seeds, two short connecting streets could each take the other's place, over and over, and the city never finished.
- **METROPOLIS buildings stand clear of the sidewalks.** Most cities had a few walls standing a little way onto the
  sidewalk, most often at a rounded corner. Those walls now stop at its edge, with their roofs and ledges still in place.
  Everything else about a seed stays as it was.
- **Cars keep to the road where a street gets narrower.** In a METROPOLIS city, a wide street can run on into a narrow one. Cars went by the wide part all the way along, so they drove on the sidewalk of the narrow part. They now go by the width of the road under them. This works on every City Gen 2.0 map as soon as you update, with no need to generate it again.
- **A street's center line keeps its brightness as you turn the camera.** On every map it could sink under the pavement from one side and go dim, or shimmer from far out.
- **Undo works after erasing a road or clearing an area.** UNDO answered "Unknown action type" and stuck there, so nothing before it could be undone either. An erased road now comes back, and
  so does everything a cleared area held: its buildings, roads, bridges and water.
- **Regenerating a city from a saved map clears its old river.** A loaded map forgot that the generator had made the river, so it stayed and the new city was built around it.
- **Water and streets no longer flicker on the map.** The lines of the ground grid were breaking through them, most of all from a high camera or by a bridge: dark streaks in the water, speckled sidewalks.
- **Items taken from a shop catalogue always reach the builder.** Added in the instant the builder was still opening that
  system, they were left out of its draft, and its next save could drop them.
- **The update notice is dark on every computer.** In a browser set to light mode it had a white background, hard to read
  in most themes.
- **TRY IT starts from the sample character's skill ranks.** In a game whose skills are ranks (UNTRAINED, TRAINED, EXPERT), every one of them stood at the lowest, whatever the sample had, and SAVE AS THE SAMPLE CHARACTER
  would then have saved them that way. The sample's ranks are now also read for what they are worth in TEST ROLL, in the value shown beside a formula box, on the map, on the CHARACTER SHEET page and in what PUBLISH says will change.
- **The GM's page always hears about a waiting hit.** Depending on what the page was busy with as it connected, it could miss them for
  the whole session, so no ! showed over the token. After a reload, the ! for a hit already waiting now comes back at once.
- **◎ and RETURN_TO_ORIGIN end right on the place.** Once you had clicked the map, a zoom from QUICK_ACCESS could end far to the side of the building, or off the screen: pressing the button also counted as a
  click on the map behind it. Only the map itself takes a press now. ◎ also aims at the whole building; one made of several parts was aimed at by its first part alone, the foot of a tower.
- **On MIRROR, the stream shows exactly what the GM sees.** Its camera was off to the side once the GM had clicked the map, spun all the way around when they turned past the back of it, and showed more or less
  of the map in a window of another size. It now keeps the GM's whole view in the window, whatever its shape, and follows more closely. Reloading the GM's page no longer puts the stream back on DIRECTOR,
  nor leaves it on the battle map they were on. A stream opened before the GM signed in is seen as LIVE, where MIRROR did nothing until it was opened again. One opened on an upper floor of a battle map
  shows that floor.
- **Leaving a battle map brings you back to where you were in the city.** The view started over from the middle of the map.
- **You can't scroll or tilt the city's camera into the ground,** nor scroll out until the map is gone. Pinching on a trackpad zooms as the wheel does; it changed the lens, and nothing set that right again.
- **A HIT rolled on the character sheet in its own tab reaches the target you picked on the map.** It rolled with no target, and its DAMAGE hit nobody, because the target was only known to the
  window you attacked from. HIT, DAMAGE and CAST now work from either window, also mixed. Another player's attack no longer closes your ATTACK ROLL box while yours still waits for its roll.
- **Tokens stay on the map while you're away.** Come back to a hidden tab or a minimized window, and any token that had moved meanwhile was thrown far off the map, then took seconds to glide back. It is now on its spot at once.
- **PROBLEMS says things by their names.** It called an item "new_item_2" when you had named it Spark. Items, types, lists, options, features, conditions and NPC tiers are now said as you named them, on PROBLEMS, TRY IT and the map.
- **The shop catalogue's DOWNLOAD EXAMPLE fits your game.** In a game made in the builder it still held a gas mask and a climbing kit from Cities Without Number, which went on sale if you uploaded it as it was. Its lines are now blanks to copy, and nothing is sold until you write one.
- **A new NPC sheet has its worked-out numbers at once** in games made in the builder. Made in the NPC library or from a token with no tier, its formulas read 0 until something on the sheet was changed.
- **A token's condition icons, vehicle and name are right above it**, near and far, on the city and on battle maps. They hung well clear of it, so in a crowd it was hard to tell whose they were. Another token standing in front no longer hides them, nor the ! for a waiting hit; a building still does.
- **The DYING box says what really brings the dead back:** HEAL on their HEALTH, or a rest. It named potions and spells, which do nothing for them.
- **A token placed again keeps its character's health.** Taken off the map and put back, a player's token took its HP from that
  player's browser, which could be out of date, and lost its armor, injuries and conditions. The server now keeps them all.
- **A token no longer covers its own health bar and icons.** From far out the token grew over its health bar and hid its name, conditions, vehicle and the ! of a waiting hit. They now
  grow and move with it at any zoom and from any angle, and the bar is always drawn over the token. A building in front still hides them.
- **A ranged AC the GM set apart shows on the sheet** in games made in the builder that have an armor field. The sheet showed only the melee number while ranged attacks used the other.
- **One NPC sheet on several tokens keeps them apart.** Opened from the second of two goblins, the sheet showed the first one's health and armor, and an armor class, name or description changed there went to the first. Each now goes by the token you opened the sheet from (its first, from the NPC library). In Cities Without Number, armor worn on the sheet now counts for every token it is on, and a new picture or name reaches all their open windows.
- **A click on a name in QUICK_ACCESS always counts.** While the app was busy redrawing, one could be lost and nothing opened.
- **A ranged hit's shot is amber again.** Its color was one the map couldn't read, so it was drawn white. From across the city it now takes longer to land and stays big enough to
  see however far out you are zoomed, as the melee slash does.
- **CHARACTER SHEET preview shows the whole sheet.** In the System Builder, the preview on the CHARACTER SHEET page was
  missing the ACTIONS tab and the health box a player has, and drew lists, items and rests empty. It now draws them from
  the draft, as the game does. HEAL, DAMAGE, TEMP and conditions can be tried on the made-up character; a roll, pick or
  rest pressed there points to TRY IT. Nothing is saved.
- **A misspelled name in a description's formula** shows as you typed it, instead of reading as 0.
- **Token placement and removal** grow and shrink smoothly without flashing at either end. Friendly and enemy NPCs keep their own shapes and colors as they fade.
- **Occupied buildings** regain their translucent theme-colored fill while a token is inside, without selecting the building.
- **Token dragging** no longer selects a building when the token is released over it. Buildings return to their normal appearance when the last token leaves unless deliberately selected.
- **City map** keeps neighboring buildings visible as a dragged token enters and leaves a transparent building.
- **INSERT keeps its place in a formula.** On a slow computer, a second name or function put in with INSERT could land at the end of the formula instead of right after the first. The cursor is now placed after each one as soon as it appears.
- METROPOLIS now ends narrow local streets at nearby junctions when carrying both approaches to a river, lake or coast would crowd the sidewalks. Bridge approaches keep priority.
- METROPOLIS now skips a lower-ranked bridge when its sloped deck, traffic space or supports would interfere with another crossing. Existing maps are unchanged.
- RING cities now skip elevated spokes that would land in water at either end.
- Standalone garages now share spare street frontage with shops, homes and workshops where there is room for separate entrances.
- Large generated cities now save buildings in smaller requests to avoid HTTP 413 errors when uploading detailed garages and other building parts.
- **ID.EXE shows a new character picture.** A picture uploaded on the sheet now reaches ID.EXE straight away, for players and for NPCs. A player with characters in several games also no longer sometimes gets another game's picture on their token.
- **A damage type picked on an item's own dice is kept.** On a gear line using its item's damage, as a unique item does, picking a TYPE wrote nothing and was gone at DONE. It now takes the item's dice with it, so a Pistol's 2d6 becomes 2d6 FIRE on that line. Picking a type on an item with several damage parts makes all of its dice that type.
- **An attack opens the sheet.** In a game made in the builder, a player's ⚔ ATTACK now opens SHEET.EXE on ACTIONS when it is closed, ready for a weapon's HIT. Before, it only turned a sheet that was already open. The sheet also comes to the front, and DICE_TRAY.EXE no longer opens empty on top of it: it opens with the roll.
- **Renaming one of the game's items on a sheet made it something else:** a Cutlass renamed lost its type and everything the Cutlass gives, and a spell renamed became one written by hand. Now it stays that item, with its new name marked UNIQUE (THE ITEM'S gives the old name back): it is worn, rolled, cast, prepared, reloaded from and counted as a material as before, only on that character's sheet. A GM renaming the game's item leaves the name a player gave theirs.
- **TEMP and MAX health could be set below 0:** a minus typed in the HEALTH panel was stored as it was. The server now holds TEMP, MAX and CURRENT at 0 or more however they are sent, both boxes take no minus, and a token already below 0 counts as none.
- **Only the GM could move the city map with WASD and the arrow keys:** every player can now. A key pressed while typing in a box, a pick list or a slider stays there and moves nothing.
- **An update reaches saved sheets at once.** What a sheet works out was only redone when something on it was saved, so after an update a spell written by hand had no CAST or PREPARE until then. The server now brings every saved sheet of the games you made up to date as it starts.
- **A spell changed by hand is cast as changed.** Its own LEVEL, COST and materials are what CAST and PREPARE go by; they used the original's, so a spell made 2nd level was still paid for as 1st.
- **ID.EXE and SITE.EXE open clear of the dashboard and the dice.** On a narrower screen they opened over the dashboard, hiding its EDIT. Until you move one, it opens between the sidebar and the dashboard, or low on the screen where there is too little room for that.
- **TRY IT's sheet no longer stays on LOADING on a slow connection.** It was thrown away and asked for again each time the character's numbers came in; it is now kept once it arrives.
- **NEW CHARACTER ticks a step only once you have done it.** A step that can be left empty (an optional Feat, fixed starting money, points to buy stats with) showed its ✓ before you had reached it. It is now ticked once you have gone past it or put something in it, and can still be skipped.
- **A shot fired right after changing the gear on the GM's view of a sheet could be undone.** The change was saved a moment later, over the shot. It is now saved first.
- **Sections closed on the CHARACTER_SHEET tab stay closed after a refresh.** It drew the plain sheet for a moment before it knew your game, and read what was closed for that one.
- **A shop's catalogue file can say whose a spell is.** A line with its CLASSES filled in was refused whole, and so was one saying "no" to a mark like RITUAL. CLASSES is now read by name, with ; between, and a mark as yes or no. DOWNLOAD EXAMPLE says how each is filled in and the downloads write them the same way. A spell that is only in an uploaded file is held to its classes when it's bought, like any other.
- **A spell learned for free from a class could be sold for gold** at a shop that sells spells or buys anything.
- **A type's CLASSES, marks and ITEMS NEEDED on a shop's shelf read as words.** They showed ids, "true" and [object Object].

Alley pavement and both edge lines now stop at the outside of the sidewalk, including angled entrances on saved maps.
- **Resting several NPCs of one sheet from the GAME tab** gave its uses and points back once per token, so five goblins got five rests' worth. Now once.
- **Typing on an NPC's sheet while something else was done on it** (a cast, an item worn) could lose one of the two. Both are now kept.
- **Publishing changes everyone's sheets at once.** A saved sheet kept the old version's numbers until something on it was next saved, though WHAT CHANGES had just shown the new ones. Publishing a version, installing a file over a game you have, or switching a house rule now works out every saved sheet in that game again, players' and NPCs', and open sheets change on the spot. What anyone typed, picked or carries stays as it is; only worked-out values change, and a class that knows its whole spell list gets any new spells in its book.
- **Renaming an item in the builder renames it on everyone's gear.** A line on a sheet finds its item by name, so an Axe renamed Great Axe left every Axe with nothing it gave: no range, no ammo, no features. Publishing (or installing) the new version now renames the lines too. Anything changed on a line by hand, like an axe made 3d12, stays through any new version, and what wasn't changed follows it.
- **A spell changed by hand is never thrown away.** A book keeps one copy of each spell, the first, so a changed one further down was dropped on the next save. The changed one is now the one kept, and two changed ones both stay.
- **A spell with a SAVE and no DAMAGE says its save when it's cast.** The log said a spell's SAVE only on its DAMAGE, so one like Gale never mentioned it. It now goes under the cast itself: SAVE: MIGHT · PUSHED BACK · DC 13.
- **Dice that didn't count are no longer shown.** A formula choosing between dice, like if(@level >= 5, 2d10, 1d10), showed both in the log with the one not taken added and taken away again. Only the dice that counted are shown, and thrown in the tray.
- **Publishing tells you about items, and everything else.** WHAT CHANGES said nothing when items or spells were added, removed or changed, nor about what a condition does, a currency's coins, ranks, how rests finish, the setup answers or the sheet's layout. Items are now listed by name under ITEMS, and the rest is said too.
- **A worn item no longer gets in the way of LEVEL UP.** Where a stat stops (20, say) was judged by the number on the sheet, so a +4 belt on a Might of 16 refused the 2 points a level brings. It is now judged by the character's own number: what was typed, points from earlier levels and anything a class or feat gives for good. Items and conditions, which can come off, aren't counted either way. LEVEL_UP.EXE shows that number, with +4 ON TOP beside it.
- **A character with every stat at its most can level up.** With no Feat to take instead, FINISH waited forever for points that couldn't go anywhere. The window now says how many points have nowhere to go and goes on without them. With a Feat still to pick, the Feats are simply there.
- **No plus sign on a total in the builder.** The line under a formula box showed what it comes to for the sample with a + even where nothing is added: a class's 2 slots said "+2", and so did carrying capacity, max health and a dying save's target. They now say the number alone. What is added to something (a modifier, what each level adds) keeps its sign.
- **The GM's view of a player's sheet now plays like the player's own.** Its HIT and DAMAGE showed as formulas with nothing to press, and CAST from it paid the slot but rolled nothing after. Now the lines show their worked-out roll buttons, CAST rolls the spell's HIT and then its DAMAGE, and a stat's roll works too, each rolled from that player's sheet and logged under their name, so the GM can play a character for its player.
- **A theme picked in the game is kept.** Changing the theme from SYSTEM_INFO used to last only until a refresh or a sign-in, then it went back to Classic (or the login screen's pick). It is now kept in the browser and on your account, the GM's as well as a player's, so it stays after a refresh and follows you to another computer.
- **SPELLBOOK.EXE's folders sat too high:** with the PREPARED line and the find box over the spells, the folder tabs started level with those words, and the open folder's line pointed at them instead of at the list. The folders now start level with the list's box. Windows with a picture over their folders, which already sat low enough, are unchanged.
- **GEAR stayed small in a big sheet window:** its list was held to a fixed height with a scroll box of its own, so stretching SHEET.EXE left empty space under MONEY. The list is now as long as the gear and the tab scrolls as one, so a taller window shows more of it.
- **A spell could be ×2 in the book**, by HOW MANY or a gift stacked onto it. A spell is now always one line: its card has no HOW MANY, a sheet saved with one ×2 goes back to one, and GIVE ITEM says "already in their book" rather than giving a spell again.
- **The ! over a token on the map took no click on a dev server:** React's StrictMode there mounts the map's labels twice, which wiped the !'s place above the map until the camera moved, so a click went to the map instead. It now sits above the map from the start. Built installs weren't affected.
- The sheet's sections (CHARACTER, STATS and the rest) remember being closed: they no longer reopen when the tab or the sheet is opened again. So do CHOICES' lists (CLASSES, FEATS) folded away. Kept in this browser, for each game.
- A feature's tags on the sheet (PICK MAGE SPELL, ROLL …, + DEFENSE) are plain words now, not boxes that looked like buttons that couldn't be pressed.
- In a game listing its type of spells first, gear naming no type (a Knife, a Waterskin) was drawn in the SPELLS table and read as a spell. A line or item naming no type is now of the first type that isn't spells.
- A spell's slot named PREPARED gave a button saying PREPAR; it now says PREPARE (INSPIRED, SECURED and STORED were the same).
- **A spell's COST in an ITEMS file no longer clashes with what installing costs.** In a game with installs, a type with a COST column of its own (a spell's) had two columns called cost, and its COST was read as an install's and refused. Its file now heads what installing costs INSTALL COST, which the import always reads. A spell's CLASSES read back unchanged is no longer counted as a change.
- **NEW CHARACTER no longer sticks when the GM types over a stat.** A GM who typed a stat on the sheet while a character was being made, over one the stats step rolls, places or buys, left NEXT greyed for good: the typed number wasn't one the step had. Now it counts as the GM's: the step takes it as done, it costs no points or rolled number, and it shows SET BY GM on the step, where only the GM can change it.
- **A loaded city's NPC token showing another NPC's sheet.** Loading a saved city (or clearing it) reuses token numbers, and the links between old NPC tokens and their sheets were left behind, so a token loaded or placed under an old number could show the wrong NPC's name, stats and portrait. Those links now go with the tokens they belonged to. Deleting an NPC from the NPC library also unlinks its tokens. Deleting a single token still keeps its link, so UNDO brings it back with its sheet.
- **Deleting a building takes its battle map images with it.** The server looked for them in the wrong folder, so the image files stayed behind on the server after the building and its battle maps were gone.
- **One class at a time while making a character.** In a game where a character can take more than one class (multiclassing), NEW CHARACTER let a player pick as many classes as they liked, so a new character could start as a level 3 with three classes. While a character is being made, a list now allows only what its PICKS says (one class), and more come with LEVEL UP. The GM can still pick past it.
- **The radio no longer starts at full volume.** Music played at the browser's full volume the first time on every visit, whatever the radio's slider said, until a slider or mute was touched. It now plays at the radio's own volume times the master volume from the start: 40% for a new player (80% radio, 50% master), and the master slider on the left now turns the radio down too, as it was meant to.
- **SIDEWALKS and SIGNAGE hold for everyone, whenever they sign in.** They were only told to whoever was online as the GM changed them, so a player signing in later saw the signs the GM had turned off, and a reload put both back on. The server now keeps them, with SIGN_DENSITY, and tells everyone at sign-in, players and broadcasts alike, after a restart too.
- **A player's request to edit a building no longer gets lost.** It was passed to the GM once and not kept, so a GM who was away, reloading or reconnecting just then never had it, and a GM with the dashboard open on another tab saw no sign of it. The request now waits until it is approved or denied, also when the player's connection dropped as they asked: the dashboard opens on PLAYERS with one waiting, and from any other tab PLAYERS flashes with how many. A request can no longer be sent in another player's name.
- **Deleting a music folder takes its tracks too.** Deleting a folder in RADIO_LIBRARY.EXE removed the folder but left its tracks (and any folders inside it) in the library, unseen, pointing at files already deleted. Everything under it now goes with it.
- **RADIO_LIBRARY.EXE says why an upload didn't go in.** A track that was too big or of the wrong kind simply never appeared. The window now says the server's reason ("over the 25.0MB limit", "is .txt, which is not supported"), and the same for a new folder or a delete that failed.
- **CUSTOM_DIE.EXE and RADIO_LIBRARY.EXE in every theme.** Their error and warning colors were fixed reds and greys; they now take the theme's, and an empty face on a die is dashed, so it reads without color. Their boxes are named for screen readers.
- **A font over 5 MB says so.** Uploading a font for a sign that was too big showed "Server error (500) · restart the backend". It now says the font is over the 5.0MB limit, and a file that isn't a font names what would do, as every other upload does. A font named with an upper-case extension (Orbitron.TTF) is no longer saved as Orbitron_TTF.
- **STABILIZE says how it went.** A player who stabilizes someone sees STABILIZED (or NOT THIS TIME) even when the map shows them STABLE first; before, the answer could vanish along with the STABILIZE button.
- **GEAR's columns no longer run into each other.** On a sheet between about 620 and 1000 pixels wide (the CHARACTER_SHEET tab, TRY IT), a weapon with many columns squeezed its words to nothing and its heads overlapped. What has no room now folds under the line, as on a narrow sheet.
- **TRY IT's dice stay in the tray.** The 3D dice in TRY IT's tray no longer draw over the builder's sidebar when it opens over them.
- **The HP bar no longer runs off the sheet.** It drew one segment per hit point, so a character with hundreds of hit points pushed the bar and its numbers out of the sheet (SHEET.EXE, the sheet tab and TRY IT alike). Up to 40 it still draws a segment a point; past that it is one bar filled to the share left. The HEALTH window's wound dots do the same past 20.
- **A character's picks only when earned.** A player could pick another class or a feat on their sheet at any time, whenever a list had room. Now, once a character is made in a game that has its own way to level up, a new class comes with LEVEL UP and anything else when a feature opens it (a level that grants a feat), or from the GM. Picks while making the character, and in a game without levelling, work as before.
- **A condition's changes read right in HEALTH.** A condition that multiplies, sets or caps a number now says so ("SPEED ×0.5", "SPEED to 0", "CARRY at most 40") instead of "SPEED +0.5", and one worked out from a formula shows its formula instead of "NaN".
- **SEND TO lists only who is here, by character.** The GM's SEND TO offers a player's token only while that player is signed in, named by their character (SAM · cody, the account small after it, so two characters of one name are told apart); NPCs on the map and floor as before. With nobody to send to it says NOBODY HERE TO SEND TO.
- **Damage names the character, not the account.** A hit or a sent roll on a player's token says the character's name from their sheet (→ SAM · TAKES 6), the token's name only where the sheet has none.
- **Condition icons on the map read now.** The icons above a token are half again as big, and its +N (more than four on) is the same square, its number bold and centered in every theme.
- **A condition icon floating where an offline player's token should be.** While a player is offline their token isn't drawn, and its health bar already went with it, but its condition icons (and a vehicle's tag) stayed hanging over the empty spot. They now come and go with the token.
- **A line of gear's card said NO TYPE while using its item's SLASHING dice.** Open ✎ on a Bone Striker line that uses the item's own damage and the TYPE picker said NO TYPE (or the column's MOST LINES ARE), so it read as if the weapon had no damage type, and dice typed there lost the item's type. It now shows the item's type faintly, with THE ITEM'S beside it, until the line has its own, and dice typed there keep it. An item with several parts says THE ITEM'S.
- **A GM running several NPCs sent one NPC's damage to another NPC's target.** In a game made in the builder, the Ogre hit Kes, then the Goblin hit Mira, and the Ogre's damage landed on Mira (the Goblin's attack had also let the Ogre's hit go). Now each character's hit waits for that character's own damage: the Ogre's reaches Kes, the Goblin's Mira. A character attacking again, or missing, lets only its own last hit go.
- **A roll shown twice in the dice tray's history.** Rolling from a sheet (a gear line's DAMAGE) opens the tray at once, and the roll could reach it before the history it asks for, which already held it: the line was recorded a second time as the dice landed. Each roll is now in the record once.
- **A typed DAMAGE in the dice log:** the bold total was the first die's sum ("[0 + 4]") instead of the whole, "4 SLASHING + 6 FIRE DMG (10)".
- **The dice log's order:** two rolls kept in the same second (a to-hit and its damage) could be read back in the wrong order when the tray opened. They now keep the order they were made in.
- **Something bought lands on the sheet of the game it was bought in, every time.** The server now places purchases itself, in the same step as taking the money, so a GM switching games just as a player buys no longer puts the item in the other game, and closing the shop or the tab right after paying no longer loses it. A purchase that won't fit (a full weapon rack) is refused before anything is charged, with the reason. Also: selling an item that gives features (a ring) now takes its features away at once, and buying one gives them at once.
- **The catalogue and item import boxes show your game's own example.** Their grey hint showed Cities Without Number's weapons (a Zip Gun) and a fixed GEAR list in every game. Each now shows your own first section, in its own columns. A type with its own PRICE column also no longer lists price twice in the catalogue files.
- **Selling back typed gear from the shop window.** A line of one of your item types, or one of your own items, could be bought but not sold back: the shop window didn't recognize it, and the sale was refused. It now sells back at the shop's buyback rate, and a new browser test sells one and checks the money.
- **A catalogue section that names nothing is now said.** A section like `[rocks]`, which is neither a shelf nor one of your item types, used to be saved quietly where no shop would ever sell it. The preview now says so, listing your types, and its lines are not saved.
- **The bank's windows now follow the theme.** BANK.EXE, PAYROLL.EXE and the GM's BANK_ADMIN.EXE drew in the classic green and grey whatever theme was picked; their boxes, numbers, chart and celebrations now take the theme's colors.
- **The bank's boxes have names a screen reader can say.** PAYROLL.EXE's amount and each player's tick box, BANK_ADMIN.EXE's Balance and Debt, and the amount you withdraw or borrow are now named, and clicking a player's name in PAYROLL.EXE ticks them.
- **Players' shops in a custom system now show the GM's stock.** A player could open a shop and find nothing on its shelves, even after the GM had saved a catalogue, until they reloaded the page, and sometimes not even then. The stock now reaches every player as soon as they sign in, and again the moment the GM saves a catalogue or changes the game. Found by new browser tests of buying and selling, written before the next change to shops.
- **Battle map start positions: two fixes.** Loading a floor's start positions no longer makes a second token for a player saved in two places. A broken save from the map is now refused instead of risking an error on the server, and it leaves the positions already saved as they were.
- **The initiative tracker's END INIT button and remove ✕ now follow the theme.** They were a fixed red and grey in every theme.
- **A dragged initiative order now stands.** Dragging someone in the tracker used to last only until the next roll, which sorted everyone by their roll again. A drag now holds: people who roll later slot in around the order as you left it, and someone who joins late stays at the bottom. The tracker still shows the roll each person made. Dragging someone back to where their roll puts them leaves them exactly as they were, however many times they were moved, and rolling again places them by the new roll.
- **Rolls landing together are no longer lost from the initiative order.** When several rolls arrived at once, for example ROLL ENEMIES with a crowd, or players joining while the GM rolled, a roll could overwrite the one before it and drop out of the order. The same was true of NEXT, removals and drags arriving together. A scene's changes now wait their turn, one after another. Found by the new initiative journeys on the test server.
- **A notice like NO_BATTLE_MAP_FOR_THAT_SCENE now shows above open windows.** It could sit behind the initiative tracker, so clicking a fight whose battle map was gone seemed to do nothing.
- **Pressing START twice no longer leaves a ghost combat.** Starting initiative on a scene that already had it running (two GM screens, or a double click) made a second, empty combat that stayed in the JOIN EXISTING COMBAT list for good. Now the running scene is left as it is and everyone is shown it again. Found by new tests that drive the real initiative tracker: starting and joining fights, rolls and ties, group style, NEXT in every style including Shadowrun's passes, removing combatants, ending one scene of a fight spread over several, and the list of combats.
- **A fight spread over several scenes counted its rounds twice.** When the GM JOINed a second scene to a combat, every scene's lap added one to the one shared ROUND, so two scenes climbed two rounds for each real one. Each scene now counts its own ROUND (and Shadowrun its own PASS), a scene joined later starts at 1, and the initiative menu lists each scene with its own count. A fight running when you update keeps the count it had.
- **FIRE and RELOAD now update the rest of the sheet.** A reload that used up a box of rounds left what the sheet worked out from the gear (such as what is carried) as it was until the next edit. It is worked out at once now.
- **Shadowrun: stun overflowing onto the Physical track now shows on the open character sheet.** When stun damage spilled over onto Physical HP, an open sheet could keep showing the HP from before the hit until something else made it reload.
- **BANK, HEALTH and VEHICLES from the sheet's own tab (8s1d).** On the ⧉ tab, clicking Cash, HP or VEHICLES now opens that window in the main CITY_NET window, as SHEET.EXE does, and the tab says OPENED IN YOUR MAIN WINDOW. If the main window isn't open, the tab says so. The vehicle you are sitting in shows at the top of the tab too, and clicking it gets you out.
- **Levelling up and making a character from the sheet's own tab (8s1c).** On the ⧉ tab, LEVEL UP READY now opens LEVEL_UP.EXE, and a character still being made shows CREATING · CONTINUE, which opens NEW_CHARACTER.EXE where you left it, the same windows as in the main app.
- **More of SHEET.EXE on the sheet's own tab (8s1b).** The ⧉ tab now has IMPORT, opening the same IMPORT.EXE as the window, and shows "THE GM GAVE YOU…" when the GM hands you something. A roll made on the tab opens and throws in the dice tray of your main window, as the table sees it.
- **The character sheet opened in its own tab now does everything SHEET.EXE does (8s1a).** The ⧉ tab had been left behind: on a built system you couldn't wear, attune or install items there, pick or drop choices, level up, spend XP, mark stats, rest or roll a weapon's damage. It can now, and a test keeps the tab and the window offering the same from here on. The tab's hints and pop-ups now take your theme instead of falling back to green, the tab follows a theme change made in the main app, a refresh no longer signs it out, it says when the connection is lost, and the roll line on it shows only your own rolls (it showed whoever rolled last).
- **Entering a battle map as the GM no longer breaks the page.** Since early October, clicking ENTER_BATTLE_MAP with the admin panel showing crashed the panel and the map with it. It works again, and the GM and a player entering and leaving a battle map are now checked on every change.
- **An item's words could be typed past what the server allows.** The ITEMS page let an item's words run to 2000 characters, but a system only keeps 1000, so a long description showed as a problem. The box now stops at 1000.
- **The builder's tour points at what it explains, on a smaller window too.** With the pages Phase 7 added, the builder's rail is taller than a laptop screen, and the tour's TRY IT step pointed at a button scrolled out of sight. The tour now scrolls the rail to the button it explains, and keeps its box wholly on the screen however many lines its words wrap to.
- TERMINATE_SESSION closes every window. GIVE.EXE, the shop catalogues, XP, LEVEL_UP, the new character, vehicles, the radio, initiative, the NPC library, the System Builder and a shop had stayed open, GIVE.EXE coming back on the GM's next sign-in.
- The copy of the database taken before a startup migration is tried again while other startup work is still running, instead of being skipped. A slow machine could start the bank move with no copy made.
- **Linked HP opens the character's health, for the GM too.** On a player's own sheet, HP and HP
  MAX open their health window when clicked. On the sheet the GM opens from the dashboard, and on an
  NPC's sheet, they did nothing; now they select that character's token on the map and open its
  health, as clicking the token would (a player's cash opens their bank). And the LINKED word beside
  every linked number is gone: the dashed border says it is kept on the token or in the bank, a small
  ⇗ marks one that opens its window, and hovering says which.
- **A roll that opens the dice tray is thrown in it.** The tray opens by itself for a roll of yours
  made elsewhere: spending recovery dice, a rest the GM called, a roll from a sheet in its own tab.
  But that roll arrived before the tray was there to hear it, so its dice were never thrown: it only
  showed in the history. Now the tray throws it as it opens, and lists it once. And a rest's line in
  the history ("SHORT REST · cody: rolled 1d4 ...") no longer shows its name with two colons.
- **The map's windows stay on the map.** Any window open on the map (a sheet, the dice tray, a
  shop) came over the system builder when the GM opened it, drawn on top of the builder's pages.
  Now the builder takes over the screen: the map's windows are hidden while it is open, never
  closed, Esc in the builder leaves them alone, and EXIT TO MAP brings each back as it was. A
  roll that arrives meanwhile waits in the tray rather than opening over the builder, and a
  battle map's floor name and EXIT stay off the builder too.
- **Names, "?" and column heads line up across the builder.** A setting's name sat above or below
  its field by up to 50px on some pages (CONDITIONS' ICON, a feature's MODIFIERS, RESTS' WEARS OFF,
  ROLLS' AGAINST), as each page placed its own by hand. Every name now sits level with the first
  line of its field, the same way on every page, and the longest ones no longer wrap onto two lines.
  The builder's pages also inherited centred text from the app, so a table's words (WORDS' terms,
  READS AS) and the notes under fields were centred while their column heads and names weren't;
  they are left-aligned now. A check in the browser tests fails any name or head out of line.
- **A rest can read the character's levels.** A builder system's rest amounts could only name sheet
  fields, stats and formulas, so "heal by your level" (`@level`, `@fighter_level d10 + @con_mod`) was
  refused, though the box's own example suggested it. Levels now work in every rest amount. An amount
  also reads a stat the way rolls do, with what the character's features add to it. The formula box
  on RESTS lists the levels under INSERT, and works a level out at the sample's 3.
- **DICE_TRAY.EXE in every theme.** The tray's board, its rim and danger color, and the building
  window's spinning render were drawn in Classic's green whatever theme was picked: they sat
  outside the app's theme. They follow it now. A roll's dice and its line in the record take the
  roller's token color as before, and a token with no color picked now takes the theme's color
  rather than green; a picked color too dark to read on the theme (a deep blue) is lightened just
  enough to read, staying that player's color.
- **A symbol's COUNTS AS list on the DICE tab.** A symbol that already counted as another (Crit as
  Hit) listed that one twice. It is listed once now.
- **Picking another roll on the ROLLS tab.** The roll's editor and its TEST ROLL panel could get
  mixed up when another roll was picked, showing two editors at once. Each now keeps to itself.
- **A system file can't stop the server.** A formula calling `constructor(1)` or `toString(1)`
  passed every check and could be published, and then each save of a sheet in that system threw
  where nothing caught it, stopping the server. Those names are now refused like any other unknown
  function. A `buildings` section naming its own kinds this way made the check itself throw, and
  is now an ordinary problem. And a system's formulas can no longer throw out into a save at all:
  should one fail, the sheet keeps the values it had and the server logs why. Found by new tests
  that put harmful names everywhere a system file has a key or a name (in the CWN example and
  two random systems, thousands of variations each), with nesting and sizes past the caps, and check that
  nothing throws, nothing leaks, and a file with problems installs only as a draft to fix.

- **A system open in the builder can be closed.** DELETE is off for the system open in the
  builder, and there was no way to close it: the only way to free one was to make or open another.
  MY SYSTEMS now has CLOSE on the open system, which saves it and leaves the builder with no system
  open, and DELETE says to CLOSE it first.
- **The builder's rail no longer overlaps itself on a short window.** Squeezed to fit, EXIT TO MAP
  lay over MY SYSTEMS (a click on its top half left the builder) and PROBLEMS over HELP. Now only
  the pages in the middle scroll, with a thin scrollbar, and HELP, SAVE and PUBLISH stay in view.

- **Parts of the System Builder ignored clicks.** The builder sits over the map, and the map's
  layer lets the pointer through wherever nothing claims it. Anything in the builder without a rule
  of its own was passed over: INSTALL A FILE took neither a click nor a dropped file, and RENAME,
  the advancement choices on SETUP, the field labels and every "?" hint did nothing. The builder now
  claims the pointer for its whole screen. A new browser test clicks every control on every page,
  and installs a file by clicking and by dropping it.

- **GO BACK TO STABLE on Windows, and after it.** On a Windows server it failed the same way the
  update did before 1.14.7 (Docker refused the `X:\` folder names), whenever the stack had last
  been started by hand; and like updates before 1.14.8 it left the stack naming a compose file only
  its helper had. It now gives Docker the folder names in the form it accepts and records the real
  compose file. Checked on Docker Desktop for Windows: going back straight after a restart by hand,
  then an in-app update after going back.

### Added

- **A roll can move a number.** AFTER THE ROLL is a sixth step on ROLLS: on a failure, a success, a critical one, any roll, or one of the roll's
  own results, a stat or a bar like stress or hunger goes up or down by a number or dice. It happens by itself and the dice log says so. Rolled
  again, only the roll that stands counts. No roll moves anything until you set it.
- **A critical from the damage dice.** Under CRITICAL HITS on DAMAGE TYPES, FROM THE DAMAGE DICE makes a hit critical when enough of its damage
  dice show their highest face, or a number you pick: say two sixes on a rifle's 4d6. It can add damage, which armor stops or doesn't, and words
  for the log, and it can wait on a house rule. It starts OFF, and works beside a critical on the HIT.
- **A weapon can hit with a skill's own roll.** On ITEMS a weapon's HIT is TYPED DICE, as it always was, or A SKILL'S ROLL: pick HANDGUN and
  it rolls just as HANDGUN's own ROLL does, with its dice that roll again, its special numbers, its changes, luck and IMPROVE BY USE. It can
  use another stat than the skill's usual one, and a PLUS. Pressing HIT on the sheet opens the skill's own box when there is a change to pick
  or luck to spend, and rolls at once when there isn't. A spell's OWN HIT can do the same, and so can a line typed on the sheet or in an
  ITEMS file: ROLL MELEE WITH DEXTERITY + 1.
- **Damage that grows with how well you hit.** A DAMAGE can use HOW MUCH IT HIT BY: 1d6 + @hit_by does 3 more for a hit of 18 against a
  DEFENSE of 15. The log says what it used. Weapons that don't use it are as they were.
- **Armor can stop some of the damage.** In a game made in the System Builder, armor could only make somebody harder to hit. WHAT ARMOR TAKES OFF, last under IN THIS GAME on DAMAGE TYPES, now lets it stop some of each hit too. It is off
  until a GM turns it on, and every game made so far plays as it did.
  - OFF EACH HIT is a column of what is worn (what is left of it, a number, or dice rolled for each hit) or a stat or formula. Several pieces add up, or only the best counts. Some kinds of damage can go past it, some of a hit can always get
    through, and it comes before resistances or after.
  - It can wear down by itself, each time any gets through or on a critical. The log says so (PLATE WEARS DOWN 11 → 10), and the number on the sheet goes down with it.
  - SOAKS FIRST is for a shield or force field that takes the whole hit until it runs out.
  - Every choice shows a worked example with the words the log will say, and the whole rule is written out in plain words under them. HELP has ARMOR, WITH EXAMPLES.
  - On an item's card, ARMOR COUNTS lets a weapon halve armor or ignore it. ACTIONS and GEAR tag it HALVES ARMOR or IGNORES ARMOR.
  - A sheet and a token's HEALTH show what soaks as a thin bar under the health, and what armor stops. An NPC's is the GM's to see until they press REVEAL ARMOR.
  - It works for hits from the map, SEND TO, hits waiting under CONFIRM, and TRY IT. A hit that waited meets the armor as it is when it is applied, so two never use up the same shield. The ITEMS file carries a weapon's ARMOR COUNTS.
- **Dice that roll again.** In a game made in the System Builder, a feature's CHANGES A ROLL can now make a die ROLL AGAIN by itself, once, when it shows so much or less: on a check, a save or every HIT, or on DAMAGE, all of it, melee or ranged,
  or one type of item's, or only what a weapon does in two hands. It keeps the new one, or the better one, and the log says both: 1 → 14 + 7 = 21.
- **Roll it again, after seeing it.** A feature with uses can OFFER A REROLL, or ADD A DIE, to a roll its player has just made. A button under the dice tray's board says which and how many are left, for the one who rolled alone, until they roll
  something else. Rolled again on a HIT, the attack is judged anew. It works on TRY IT and on an NPC's sheet too.
- **More about who gets a feature, and what its spells cost.** All off until you use them:
  - ONLY FOR A LATER CLASS, beside ONLY FOR THEIR FIRST: the few things taking up a second class teaches.
  - FROM LEVEL, on a feature of a list with no levels of its own, such as a people or a background: not on the sheet until the character is that level, which it says.
  - PICK FROM: SPELLS THEY KNOW, on a feature that teaches spells: the player picks from their own book, and the feature's PAID WITH is then true of those. The spell stays one line in the book.
  - PAID WITH: A SLOT AND A USE, for a spell they may cast only so often even with slots left. CAST takes both and says how many are left.
  - NOT SPELLS, beside a critical's extra dice.
- **Attack with advantage.** In a game made in the System Builder, tick HIT, ON EVERY WEAPON AND SPELL for one of its rolls, and that roll's changes, such as ADVANTAGE and DISADVANTAGE, are small buttons beside HIT on ACTIONS. Light one, or
  neither, and HIT rolls at once with it. The dice stay the weapon's or spell's own, both d20s show in the tray, and the log says which was kept. A change that costs something says what, and takes it.
- **Conditions pick ADVANTAGE or DISADVANTAGE for you.** A condition can TURN ON a roll's change for whoever has it: POISONED can light DISADVANTAGE on attacks and checks. ON THEM does it for whoever attacks them, a melee attack, a ranged one or
  any: PRONE can give ADVANTAGE from close by and DISADVANTAGE from afar. One with a number can start at a step, from 3 up. The sheet says why, both together are a straight roll, and you can always press it to turn it off.
- **A condition on an NPC's token changes its sheet.** A condition's modifiers now count for an NPC as they do for a player, by the same switch on the GAME tab: a Troll that is SLOWED shows, rolls and defends with its slower numbers. Tokens placed
  from one sheet each keep their own, and the sheet shows the token it was opened from.
- **A critical hit only from some.** A condition that makes a hit critical can do it ONLY FROM an attacker with a feature, an option or an item you name. Everyone else's is just a HIT.
- **More ways to set up spells, uses and level ups.** In the System Builder, each off until you set it:
  - **Uses back at two rests.** ALSO AT names another rest that gives a feature's uses back, all or some, such as one at a short rest and all of them at a long one.
  - **A cost picked when pressed.** SPENDS can be THEY PICK, from one number up to another, and its dice can read `@spent`: spend 3, roll `3d6`.
  - **Temporary health from a spell or item.** An item with a HEALING column can give temporary health instead.
  - **How a spell grows.** PER LEVEL ABOVE can come once for every 2 levels (or more), and TARGETS says how many a spell reaches and how many more when cast higher. CAST, PAY WITH and the log all say it.
  - **Cast without a slot.** Spells a feature teaches can be PAID WITH a slot, the feature's own uses, or nothing. The last two add CAST FREE beside CAST, with how many are left.
  - **A set number of swaps.** A class can say how many spells may be swapped at each level up, out of all it taught. LEVEL_UP.EXE counts them.
  - **An increase that leaves stats out, or trains.** BUT NOT names stats the points can't go to, and ALSO TRAINS raises the rank tied to the stat raised, such as its save.
  - All of them are in the files a list and the items download and import.
- **Points an option gives are spent while making the character.** In games with levels, points from a pick in NEW_CHARACTER.EXE go on right under it, and can be taken back until you finish. NEXT waits for them. They used to wait on the sheet, under WHAT EACH LEVEL GAINED.
- **SHOW and HIDE on a password.** Every password box when signing in, making an account or setting a new password has a SHOW button. Each box starts hidden and shows on its own.
- **A tier's own attack says MELEE or RANGED.** An attack you write on an NPC tier has ATTACKS and ANIMATION, as an item has, so a rock a troll throws can be RANGED in a game whose weapons are MELEE. Its line on ACTIONS says which, its hit plays that way on the map, and a condition that makes MELEE hits critical leaves it alone. Both start as its type, so tiers you already have are as they were.
- **Room for bigger games.** A game made in the System Builder can hold 1,000 items (it was 600), 60 lists (40), 60 NPC tiers (20), 30 resistances on a condition, a feature or a tier (10), dice of 400 characters (200) and 1 MB in all (512 KB), after a game of that size was
  measured and still opened, saved and typed quickly. Past ten NPC tiers, GENERATE_SHEET and TRY IT have a FIND box over the list, and on NPCS the list scrolls by itself, so the settings stay beside it.
- **What each skill rolls, on the sheet.** On STATS & RULES a group of stats can SHOW WHAT EACH ROLLS: all that a stat adds to its roll, worked out, is said by its ROLL, `+7`, and follows what is worn, picked and leveled. Only where a stat has one roll, and one
  that adds a number to its dice. Off to start, in every game.
- **Uses that come back a few at a time.** A feature's uses, or an item's charges, can come back only in part at the rest that refills them: GIVES BACK SOME, a number, a formula or a roll like `1d6 + 1`. The sheet says so beside the boxes, the rest's line in the
  log says what was rolled and what came back, and the files a list and ITEMS download have a `back` column for it. ALL of them is still how it starts.
- **More for critical hits.** In the System Builder, a critical can add more of its damage's first die past what it does, by a number or a formula on the attacker's sheet, for melee attacks or any: `(DICE TWICE, 2 MORE)`. A condition can make a hit on
  whoever has it critical, a melee one or any, and the log names it. Criticals, the extra dice and that can each wait on a house rule, so a table that doesn't like them switches them off on the GAME tab. TRY IT tries all of it.
- **A lowest number on a roll.** In the System Builder, a feature's CHANGES A ROLL has COUNTS AT LEAST: EACH DIE counts as at least 10, or THE TOTAL never comes to less than 15, by a number or a formula. ONLY IF says when, such as only on a skill the
  character has something in. It is always on, never asked, and the log says both numbers: `[4 → 10 + 7 = 17]`.
- **Rolls a feature gives have a button.** In the System Builder a feature could be given a roll, and the sheet only said so in words. Now each has a button, on ACTIONS and beside the feature, on players' sheets and NPCs': ROLL TRICK DIE rolls in the dice tray like any other roll, with its changes, luck and conditions. It takes a use as USE does, and is grayed out with none left; set ROLLING IT to SPENDS NOTHING for dice rolled after USE. Where the feature spends a slot, the roll can read `@slot`, the level of the one spent.
- **Only for a first class, and only some of a list.** A class's feature can be ONLY FOR THEIR FIRST CLASS: armor, saves and starting skills a
  second class doesn't give. A feature that opens a list can offer ONLY some of it, like a class's eight skills of all eighteen; you can still give a
  player another one yourself.
- **A condition can set a number AT LEAST.** `AT LEAST 16` lifts a lower Defense to 16 and leaves a higher one alone, as a feature's modifier already could.
- **Spells a feature gives.** LEARNS SPELLS has two new ways to teach. THESE SPELLS names them: they are in the book and always ready, whoever's list
  they are on. MORE TO PICK FROM adds the ones you name to what its class's other features offer.
  - CAST WITH says whose HIT, DC and MODIFIER they roll with: ITS CLASS'S, or ITS OWN, for a gift that has nothing to do with a class.
  - A casting pool has a MODIFIER, and a spell's DAMAGE or HEALING can say `@cast_mod`: `1d8 + @cast_mod` is the caster's own, whichever class casts it.
- **A feature can put a condition on, and give temporary health.** PUTS ON, under a feature's USES, names one of your CONDITIONS, on THEMSELVES or
  on WHO THEY PICK. One press of USE spends the use and puts it on; it ends as CONDITIONS says, or when it is taken off.
  - WHO THEY PICK is sent from the dice tray as healing is: PUT ON ▾ under its line. A player sends it to other players and friendly NPCs, the GM to anyone.
  - HEALS can be AS TEMPORARY HEALTH: the higher of what they have and this, never added. And it can heal THEMSELVES, at once, with nothing to send.
  - The log says it all in one line: "Bram used FURY · 1 LEFT · RAGING ON".
- **A feature can spend another's uses, or a spell slot.** Under a feature's USES, SPENDS says what using it takes: ITS OWN USES, as
  before, ANOTHER'S USES (whose, and how many), or A SPELL SLOT of a level or higher. Several features can share one count, back on one rest.
  - On the sheet it says SPENDS 2 FOCUS and has USE, on ACTIONS and on its card, grayed out with why when too few are left. For a slot, the
    player picks which one pays, as CAST asks. A feature that HEALS pays the same way, and its dice may read `@slot`, the slot's level.
  - The log says it for everyone: "Wren used STAGGERING BLOW · 1 FOCUS · 4 LEFT".
- **NPCs that arrive ready to fight.** A tier on the NPCS page has BRINGS and RESISTANCES. + FROM ITEMS finds one of the game's items by name, and + WRITE ONE makes a thing only that tier has, like a bite, with the columns of any of your item types. An NPC made with GENERATE_SHEET has them at once: weapons in hand with their HIT and DAMAGE on ACTIONS, armor worn, implants installed and spells prepared, and its defense counts what it wears. What it resists starts on its sheet, where the GM can change it. A tier with neither works as before.
- **A token's defense can come from the sheet.** In the System Builder, DAMAGE TYPES has WHAT AN ATTACK MUST BEAT: DEFENSE is TYPED ON THE TOKEN, as it has been, or FROM THE SHEET, where IT IS one of your game's formulas or stats, and
  another AGAINST RANGED attacks if you like. The token of every character, and of every NPC with a sheet, then has that number and follows it: armor put on, a condition, a level. A token with no sheet keeps the number typed on it. The GM
  can still type one, on the sheet's box or in ID.EXE: the difference is kept (+2 BY THE GM) and moves with the sheet, until BACK TO THE SHEET'S. Before you publish, the builder says that tokens with a sheet will take the sheet's number. Every game stays as it is until
  its GM changes it.
- **Critical hits, by your game's own rule.** In the System Builder, DAMAGE TYPES has CRITICAL HITS under IN THIS GAME: a critical is A FACE of the die (that or higher) or BEATEN BY how much, either one a number or a formula read on the
  attacker's sheet, so a feature can change it. It then rolls the damage dice twice, doubles the total, adds the dice's highest, or is only said, by itself, on the next DAMAGE. The die's highest face can always hit and its lowest always
  miss. A weapon can have its own number (CRITICAL ON, on the ITEMS page and in the ITEMS file). The log and the map say CRITICAL, and TRY IT plays it both ways. It starts at NONE, so games already made play as they did.
- **THE AVERAGE IS, on the LEVELS page.** Where a level can take the average of its die for health, pick HALF THE DIE (5 on a D10, as it has been) or ROUNDED UP (6 on a D10). Every game stays on HALF THE DIE until its GM changes it. Changing it also
  changes the levels characters took the average for. Rolled levels, and ones the GM set, stay as they are.
- **The GM picks how each NPC looks on the map.** TOKEN on an NPC's sheet has a color for its token, on the spinning shapes and on photos, and its ring where TOKEN_STYLE is PHOTO. Red and blue are only what enemies and friendlies start with, and RESET puts them back. All the tokens of that sheet have it, and so does a copy of the NPC.
- **Photo tokens.** TOKEN_STYLE on the dashboard's GAME tab turns every token, a player's, an enemy's or a friendly's, into their portrait on a ring in its color, on the city map and on battle maps. RHOMBUS, the spinning shapes, is still the start. The picture sits as CROP.EXE has it, coming out over the ring if they do; with no picture it is their first letter. An NPC with SHADOW on is a dark shape to the players; the GM sees its face, with a small crossed-out eye on the ring to say so.
- **13 rings to pick from.** With TOKEN_STYLE on PHOTO, TOKEN_RING in CHARACTER_CONTROLS shows your token and every ring, moving: CIRCUIT, CODE RAIN, NEON, ELECTRIC, RADAR, HAZARD, RUNES, STARS and more. It stays with your character, and CROP.EXE shows it too.
- **TOKEN ANIMATION, ON or OFF.** In SYSTEM_INFO, each person's own and kept on their account. OFF, rings and spinning shapes hold still on your map. It starts OFF on a computer set to show less motion.
- **CROP.EXE: say where the face is in a portrait.** CROP under the portrait on the sheet, for a player on their own and for the GM on anyone's or an NPC's. Drag the picture and zoom it on the token's ring. A picture with a see-through background comes out over the ring by itself. One with a background can have it cut out by hand: CLICK IT AWAY, ERASE, RESTORE, with a brush size and a circle that shows what the brush covers. The window lists the steps, and ticks the first when the background is gone. The uploaded picture is never changed, so START AGAIN always works. The sheet, the initiative tracker, ID.EXE, MY_CHARACTERS and the NPC library show the face as it was cropped. The upload now says a picture with no background is best.
- **Every window can be minimized.** The – beside its × leaves only its title bar, where it is and as narrow as its name, still there to drag. A double-click on the title does the same. What you typed and where you had scrolled are
  kept, and it goes on working: its title blinks when something new comes in, such as a message, a roll or your turn. Its own button on the sidebar puts it back too.
- **A save button beside names in NPC_LIBRARY.** Renaming an NPC or a header, or typing a new NPC's name under a header, now has a [>] at the end of the box. Enter still works.
- **One UNDO for a whole city.** A generated city took six presses or more to take back, one for each part it was saved in. Now one press takes back all of it, and after REGENERATE the same press brings back the city that
  stood there before, down to its last building. A generation that fails halfway is one UNDO too, and so are PURGE_ALL_OVERPASSES and overpasses drawn together. UNDO waits while a city is still being saved.
- **A sign while a big map loads.** Opening a city of thousands of buildings, or loading a saved one, left the page still with nothing to say why. A small window above all others now says what it is doing: receiving the map, drawing the streets, drawing the buildings.
  The GM who pressed LOAD sees the city's name. Players see THE GM IS CHANGING THE MAP. If the server doesn't answer, it says so and tries again by itself, or press TRY AGAIN. A small map shows no sign, and neither does NEW_MAP.
- **STREET LIGHTS on the dashboard's CITY tab.** Lamps along every street in your theme's color, on both sides of a wide one, with crossings, bus stops and vending machines. They start on, for everyone at the table, and
  older and hand-drawn maps have them too. LIGHT_DENSITY, under LIGHT SETTINGS, takes lamps away or adds them, and the others stay where they are. GROUND GLOW turns off the light they throw and keeps the lamps.
  The lamps on an overpass or a highway light its road the same way.
- **SIGN_ART: your own pictures on the city's signs.** SIGN SETTINGS has a SIGN_ART button that opens SIGN_ART.EXE, with every picture the city uses: banners, screens, posters, tall signs, neon and shop signs. REPLACE hangs a PNG, JPG or WEBP of yours in its place, on every map of the server and for everyone, and takes the camera to a sign that shows it. ⚙ FIT says how it fits: ZOOM TO FIT, FILL, TILE (1 to 6 across) or WHOLE PICTURE. PUT BACK gives a sign the app's picture again, and PUT ALL BACK does it for all of them. Your picture is cut to size in your browser, so players only load a small one. Nothing on the signs moves for you while the window is open.
- **New building signs.** Big banners up the sides of tall buildings, screens, neon, posters, company signs out from the corners, letters on roofs, names over doors, and tubes of light on some towers. They light up the wall and the ground around them, a few move or
  glitch now and then, and they only go on walls that can be seen. A building you gave a name has it in lights over its door. They go on every map you already have, and SIGNAGE and SIGN_DENSITY work as before.
- **BIG BANNERS, MOVING SIGNS and LIGHT LINES under SIGN_DENSITY**, in a SIGN SETTINGS folder you can shut, and GROUND GLOW under it. Banners on SOME tall buildings or on EVERY TOWER, and movement, the lines of light and the light on the ground on or off. For everyone at the table. Nothing moves for someone whose
  device asks for less motion.
- **Traffic that drives like traffic.** Cars used to run from one end of a street to the other and vanish. They now turn at corners, follow each other, give way to the wider street and to whoever came first, and go one way
  around a roundabout, on both of its lanes: a car on the inside merges to the outer lane before it turns off. They are twice as big as before, and one on a corner brakes for whoever is in its way. They use bridges, highways and ramps too. A car only fades out at a real dead end or the edge of the map. Works on every map, old ones and the ones you made by hand.
- **Busy streets and quiet ones.** More cars go where the buildings bring them: MARKETS and bars the most, then LANDMARK and CORPO, with fewer around SLUMS and INDUSTRIAL and none for a park. Large buildings bring more than small ones, and a
  BUILDING TYPE you set counts first.
- **TRAFFIC on the dashboard's CITY tab.** OFF, QUIET, NORMAL or BUSY, for everyone at the table. It is saved with the map.
- **RENDER DISTANCE.** Each person picks how far they see on the city map in SYSTEM_INFO: NEAR, FAR or NO LIMIT. It starts on NO LIMIT, which shows the whole city from any height. NEAR and FAR fade the far side into the dark and stop the zoom before the map is gone. Kept in the browser, so a laptop and a desktop can each have their own; the GM's choice changes nothing for the players or the stream.
- **Something on the open spots of a city.** A new METROPOLIS city still had empty ground between its buildings. Now what suits the block goes there: landing pads, holo globes and unfinished towers with a crane on corporate and high-end blocks,
  food courts and ball courts in the rest of the city, tanks with pipes to the building next door in industrial areas, and stacked container homes in the slums. OPEN_SPOTS, on CITY_GENERATOR's BLOCKS page, sets how much: OFF, HALF,
  MOST (three in four, where it starts) or ALL. Another setting changes only these spots and nothing else in the city. Cities you already have stay as they are.
- **Eleven more structures to place by hand.** Three landing pads, two food courts, two ball courts, an unfinished tower, tanks and pipes, container homes and a holo globe are at the end of ARCHITECTURE 2.0, under PREMADE STRUCTURES.
- **Something on every block by the water.** Beside a river, lake or coast, METROPOLIS left the corners between its streets and the bank bare, and many blocks there had one building and a lot of nothing. They now
  get a building with a wing along each side of the corner, an overlook with benches and lamps facing the water, or, on up to a third of the bare corners, a shipping dock: containers and a shed on the block, and across the street
  a quay with two cranes and a ship. A large block can get two or three of them. Plazas stay rare, about one city in ten. The same seed gives the same streets and buildings, with these added; saved cities stay as they are.
- **Four more structures to place by hand.** ARCHITECTURE 2.0, under PREMADE STRUCTURES, has a Corner Building, an Overlook, a Shipping Dock and a Plaza at the end of its list.
- **Plazas in METROPOLIS.** A roomy block that nothing fits on gets a square: a monument, a path straight to each street around it, benches and lamps, holo trees in planters and sometimes a stand or two. About 1 city in
  10 has one, mostly by the water or in an area you drew by hand.
- **A market under the ramps.** Between the highway and each of its ramps there is now a row of market stalls with awnings, some with a counter, facing the street below. They are real buildings like any other: click one to name it, write notes or give it a battle map.
  A stall is left out where something else stands, and a ramp with room for fewer than three has no market. They come with OVERPASSES in a METROPOLIS that has a highway. The rest of the city stays the same for the same seed, and cities you already have don't change.
- **Ramps on and off the highway.** Where the highway passes over the avenue it now has four ramps: on each side of the road one comes down just before the avenue and one goes up just after it, so every way on and off is there. Each is one lane,
  with arrows the way it goes, and the highway's wall is open with a dashed line where the ramp leaves it. Cars use them: they move out of the outer lane and down to the street, or up from the street and in. The street next to the avenue passes under
  the ramps, and the blocks beside them stand a little farther back. Beside water the avenue is often not under the highway. There the ramps are at another street, on each side of the water that has the room, so you can get on and off the
  bridge. Where a stretch is too short for ramps, the highway's own end is the way on. Tokens stand on a ramp as on any road, and the line after generating counts them. A ramp is a part of its highway, so it has no window or name of its own. Cities you
  already have don't change; the same seed with OVERPASSES on gives a different city where it has a highway.
- **The highway comes down to the street.** At both ends of the city the highway now eases down to the street along the edge, where it used to stop in mid-air, and cars drive up and down there. Its low ends are solid ground, like
  the short overpass has. The first street in from each edge still passes under it, and the wide street below ends at that one. So both sides of the water are joined for cars wherever a highway crosses it. Cities you already have
  keep the highway they were made with; the same seed gives a slightly different city near the two ends.
- **A highway above the city.** A new METROPOLIS city with room for it has a highway from one edge to the other, high above its widest street: four lanes with cars in them, walls with a lit line, and lamps. The street
  below stays open all the way, with the highway's legs at the edges of its sidewalks and never in a street that crosses it.
  Campuses, courts and rows of buildings still face that street, clear of the road above. It takes the place of the short overpass and goes by the same OVERPASSES: ON/OFF. Nearly every dry
  city from about 350 wide gets one, in an area you drew by hand too. Where water runs close along that street, the short overpass stays, if it fits. The RESULT page has a Highway row that takes you to it, and the line after generating counts it. Cities you already have don't change, but the same seed with OVERPASSES on now gives a different city wherever
  a highway fits.
- **The highway crosses water.** About half of all RIVER cities and most LAKE cities now have one too. From bank to bank it is a bridge, and it works like any other: click it, name it, put battle maps on it, and pick its style and
  tower height with EDIT. It keeps its four lanes, walls and lamps in every style, and has no sidewalk. It is the only way across there: the street below ends at the road along each bank. The city's needle tower stands on the
  highway's bridge if it has room, and over a wide lake the highway runs on legs in the water. Cars drive across from one end to the other.
- **Look around a city you just made.** Once CITY_GENERATOR starts on a city, the camera is yours: drag to move, right-drag to turn, the wheel to zoom, and a click picks out a building or a bridge, ready to EDIT when you close the generator. The area stays picked, with a thin line around it, so REGENERATE and every setting still work on the same place. NEW_AREA, over GENERATE, looks straight down over it again to pick another, and LOOK_AROUND goes back. A click while picking an area no longer throws away the one you had.
- **Overpasses look the part.** The overpass in a new METROPOLIS city has four lanes with dashes between them and a low wall down the middle, which carries the street's light line over. A wall with a lit line runs
  along each side, lamps stand over the lanes, and its low ends are solid ground. Its legs stand in pairs, the first ones at the edge of the sidewalk of the street below, never in a street or on a sidewalk. Cars keep
  to their lanes on it. Cities you already have keep the overpass they were made with; the same seed gives the same city with the new one.
- **Overpasses in cities with water.** In a METROPOLIS city, one of the two widest streets goes over the other where they cross. Until now that took a dry map with OVERPASS_DENSITY on HEAVY. Now it works beside a river, a
  coast or a lake, inside an area you draw by hand, and around what an earlier city left standing. If the widest street has no room for its ramps, the other one goes over. There is room in about half of all river cities, nearly
  all coast cities and few lake cities, where the crossing is mostly under water. The CITY_GENERATED list in the panel has an Overpass row that takes you to it, or says what it needs.
- **BRIDGES and OVERPASSES are set apart.** OVERPASS_DENSITY is now BRIDGES and only sets how many roads cross the water. OVERPASSES: ON/OFF is new, for METROPOLIS, and starts ON. A seed with room for one gives a different
  city than before; turn it OFF to get the old one back. The line after generating counts both, where it used to call an overpass a bridge.
- **Battle maps on bridges.** A bridge can have battle maps of its own, on as many levels as you like, and they work just like a building's. Pick the bridge, press EDIT, then BATTLE MAPS. The GM goes onto them with ENTER_BATTLE_MAP
  in the ADMIN panel, players with ENTER BATTLE MAP in BRIDGE.EXE. Tokens, start positions, MAP SCALE for each level, fights, JUMP TO SCENE and the stream all work there, and ⚔️ hangs over the bridge while someone is on it.
  They come back with UNDO and are saved with the city. It works on every bridge over water, also those drawn by hand and on the maps you already have.
- **Players can ask to write about a bridge.** BRIDGE.EXE has the same REQUEST_EDITING_RIGHTS button a building has. The GM sees the bridge's name on the PLAYERS tab, with APPROVE and DENY. Once approved, the player can change its name, its description, who's here, and ★ or !. Its style, tower height, sidewalk, photo and notes stay the GM's.
- **The GM picks how a bridge looks.** EDIT_BRIDGE has three new settings, and the map shows each pick at once, before you save. **STYLE:** NEEDLE TOWER, NEON GATES, CABLE TOWER, PLAIN, and two new ones, ARCHES
  and SUSPENSION. A style that doesn't fit is off, with what is in its way: a street, a building, another raised road, or a bridge that is too short. **TOWER HEIGHT** goes from just above the traffic up to well over
  the city's own pick. **SIDEWALK** is on or off. AUTOMATIC gives each one back to the city. It works on any straight bridge, drawn by hand or from an older map too: those keep the look they have until you pick a style.
  What you build beside a bridge later never moves its towers. UNDO, saved maps, the stream, BRIDGE.EXE and the map export all go by the new look.
- **Bridges work like buildings.** Click a bridge on the city map and it lights up and opens BRIDGE.EXE: what it is and how long, its description, WHO'S HERE, a photo or the bridge itself turning, and GM NOTES that only the GM
  sees. In the ADMIN panel, EDIT gives it a name, a description, who is there, a ★ or a !, a photo and GM notes, and DEL takes it down after asking. A bridge someone named or wrote about turns purple as a named building does,
  and is listed in QUICK_ACCESS, where ◎ flies to it. BROADCAST PING shows everyone where it is, and the stream shows its card while the GM has it picked. Until someone names it, it's BRIDGE 1, 2, 3 and so on.
  This works on every bridge over water, also those drawn by hand and on the maps you already have. A road raised over dry land is a piece of street, so a click on it does nothing. REGENERATE takes a bridge down
  with its river, a named one too, and now says how many of those go before it starts.
- **SMOOTH water in DRAW_WATER.** DRAWING_MODE has two choices: SMOOTH, the default, takes the shakes of your hand out of the line when you let go, and AS_DRAWN saves it exactly as you drew it, as before. SMOOTH works on ponds and large lakes alike,
  and keeps rivers and narrow creeks open. Water already on the map stays as it is.
- **New bridges in METROPOLIS.** The longest bridge in each new city is its landmark, a tall needle with cables down to the road. Short ones pass between neon gates, and the rest hang from a cable tower, or two on a very long one. They stand about half as tall as the buildings around them, so a bridge downtown rises higher than one out by the edge, and have the buildings' colors.
  The deck is one smooth curve in the colors of the streets, and the sidewalk now goes on over the bridge from both banks. Where a tower has no room beside a street or building, the bridge stays plain. Overpasses on dry land get the smooth deck and sidewalks too. Cities you already have, bridges you draw yourself and every other layout look as they did.
- **See what an update brings before you take it.** The update notice now has a WHAT'S NEW box, a few plain lines for
  each version since yours, and a link to the full changelog. **Check for update** in SYSTEM_INFO shows it too. If the
  notes can't be read, it says so and you can still update. After a big update, like 1.14 to 2.0, the same notes open in
  a window at the GM's first sign-in, until it is closed.
- **HELP for everything new in the System Builder.** Two new topics: MAGIC, START TO FINISH, five steps from a class's casting pool to a spell cast at the table, and CHARACTERS AND NPCS, who plays whom. The page topics, the tour and A HIT, START TO FINISH now cover kinds of action, animations, healing, shared spell slots, conditions that stop actions, and numbers in descriptions.
- **Stress, sanity, humanity, corruption.** The System Builder's RULE LIBRARY has a card for numbers that build up or wear down, up to three in a game. Start from a preset and change anything: which way it goes, its most (a number or a formula), what happens at each point, and what a rest gives back. At a point it reaches, or when it moves far enough at once, a condition goes on the character's token, your own words are said, or both.
  Each shows at the top of the character sheet with its points marked on the bar, and − and + by a number or dice such as 1d6. Only the player and the GM read how it changed; a condition it puts on shows to everyone. Formulas and rolls read it by name, and NPCs can have it too.
- **TOKEN_CONDITIONS, on the dashboard's GAME tab.** A box to show or hide the condition icons above the tokens, on the city map and on battle maps, for the whole table at once. On to start. Off, the conditions stay on the tokens, and the ! for a waiting hit still shows.
- **Drag NPCs from the library onto the map.** Let go on the ground, everyone picked is placed there; let go on an enemy or friendly token, that token uses the NPC's sheet. What letting go does is said beside the pointer.
- **Several tokens of one NPC at once.** HOW MANY beside PLACE AS in NPC_LIBRARY.EXE, up to ten: they share the NPC's one sheet, and each has its own health.
- **MY_CHARACTERS.EXE.** A MY_CHARACTERS button under CHARACTER_SHEET opens your characters in the game being played, up to 20, as cards with
  their portrait, level, species, class and health. **PLAY** puts the one you are playing away, with their health, gear and money, and your token
  becomes the other. **VIEW** opens one that is put away, to look at. **NEW CHARACTER** begins another, and **+ BACKDROP** puts a picture of
  your own behind a card. **DELETE** removes one that is put away for good, once you type their name exactly. A dead character says so on their card, to you and your GM only, and can still be played. In any game, not during a fight.
- **Bring a saved character in as a new one.** IMPORT now asks: AS A NEW CHARACTER, which puts the one you are playing away, or over them as before.
- **PLAYERS_SWITCH_CHARACTERS, on the dashboard's GAME tab.** When players may make and play another character: ANY TIME (to start), ONCE DEAD, or
  ONLY THE GM. The GM always can, from PLAYER CHARACTERS in the NPC library.
- **DEAD MEANS.** WHEN HEALTH RUNS OUT on the RULE LIBRARY takes your own words for what dead means in your game, beside STABLE
  MEANS: "Only a priest brings them back." They show in the DYING box of a dead character, to their player and the GM.
- **PLAYER CHARACTERS in the NPC library.** A new folder at the top of NPC_LIBRARY.EXE lists every player's characters under
  their name, with health and whether each is playing, put away, down or dead. **PLAY** puts a character on their player's
  token and puts the other one away, health, gear and money with it; **+** beside a player begins them a new one. **BRING
  BACK** returns a dead one at 1 HP. **TURN INTO AN NPC**, or dragging one onto a folder, makes an NPC like them while the
  player keeps theirs. **REMOVE** is for good, and asks first. A put-away character opens to look at and EXPORT. Only the main GM sees the
  folder, not a player given editing.
- **Save a character to a file, and bring them back in.** In a game made in the builder, EXPORT beside IMPORT on a character
  sheet saves the character at the level they are now, with full health and fully rested. EXPORT.EXE shows what the file has
  that differs from right now, and nothing changes at the table. IMPORT reads the file back over the character you are playing:
  their picks, spells, gear, health and armor as they were saved. Conditions are off, money is only written down, and your
  portrait stays. Not in a fight, unless the GM does it. The dice log says when a character was imported.
- **TOKEN_HEALTH_BARS, on the dashboard's GAME tab.** A box to show or hide the health bars beside the tokens, on the city map and on battle maps, for the whole table at once. On to start. Off,
  nobody sees a bar; clicking a token still opens its HEALTH as before.
- **Headers inside the NPC library's folders**, such as a building's floors. + HEADER makes one; click it to close or open it, drag it into order, rename it with ✎, or tick its box to pick
  everyone under it. Its + makes a new NPC right there: type a name, press Enter, and the box stays for the next. Drag NPCs under a header in the list or, on the left, under its folder: hold
  them over the folder a moment and its headers open. Deleting a header leaves its NPCs in the folder. Which headers you closed is remembered in your browser.
- **Right-click menus and keys in NPC_LIBRARY.EXE.** Right-click an NPC, a folder, a header or the empty space for what can be done there. F2 renames an NPC or the open folder, Del deletes
  (it asks first), Ctrl+A picks all, Ctrl+C, X and V copy or move NPCs between folders, and Ctrl+Z takes back the last change. Renaming an NPC here changes its name in the library only;
  the name on its sheet and on its tokens stays.
- **COPY in NPC_LIBRARY.EXE** makes another NPC like the one picked, or like each of several, with a sheet of its own and the next free number: Goblin, Goblin 2, Goblin 3.
- **Folders in NPC_LIBRARY.EXE are yours to arrange.** + NEW FOLDER makes one, even empty, and a folder stays when its last NPC leaves. Drag NPCs onto a folder to move them, all
  you have picked at once, and drag the folders themselves into the order you want. With a folder open, ✎ renames it, ▲ and ▼ move it, and DELETE FOLDER sends its NPCs to UNFILED: none
  is deleted. UNDO takes back the last of these. The folders you already have are all there, and each game keeps its own.
- **An NPC's sheet says what a condition stops,** as a player's does: STUNNED on its token, and ACTIONS on its sheet says NO ACTION, BONUS ACTION OR REACTION UNTIL IT ENDS, with its pips crossed out and what takes them tagged STOPPED. In the GM's window and in the window of a player the GM gave the NPC to. Nothing is held back; a thing used anyway is said in the log. When one sheet is on several tokens, it goes by the token you opened it from.
- **ANIMATION, on the weapon.** Beside MELEE or RANGED on the builder's ITEMS page, pick what a hit plays on the map: SLASH, STAB, SMASH, SHOT, ARROW, BURST, BEAM, BLAST, or a LIGHTNING, FIRE, ICE or WATER STRIKE. Pick one for a whole type, and another for one item, like a BLAST for one spell among many. A small preview beside it plays it as everyone will see it. Unpicked, MELEE is a SLASH and RANGED a SHOT. Every one goes from the attacker to the target, in the color of the weapon's first damage type (fire orange, cold pale blue), and is never too small to see however far out the map is; the four strikes keep their own color. The sheet still says only MELEE or RANGED. ITEMS files have an animation column.
- **MELEE or RANGED, on the weapon.** On the builder's ITEMS page a type of item that has a HIT or a DAMAGE says how it attacks, MELEE or RANGED, and one item can say otherwise: a throwing knife among swords. Each attack on the ACTIONS tab says which. When it hits, the map plays by it: a melee attacker's token dashes to the target, strikes and goes back to where it stood; a ranged one shoots from where it stands. The token's place never really changes, and there is still one ATTACK button. Games already made need nothing done: spells and weapons with ammunition start RANGED, the rest MELEE. An ITEMS file has an `attacks` column.
- **Help writing numbers into a description.** The words of items, spells, features, improvements and moves now have the formula button beside them. It puts in a ready-made formula or a name at your cursor, braces included, and under the box you see what a sample character reads. A misspelled name is pointed out, with a button to fix it.
- **Numbers that work themselves out in a description.** Put a formula between braces in the words of an item, spell, feature, improvement or move, and each character reads its number: "You fire {if(@level >= 5, 2, 1)} beams" says 1 at level 4 and 2 from level 5. It reads right on ACTIONS, the spellbook, the CHARACTER tab, the shop, gift notices, and in LEVEL_UP.EXE at the level you are about to reach. A formula with a mistake in it simply shows as you typed it.
- METROPOLIS plans river bridges between waterfront sidewalks with flat connections through intersections. Urban flyovers adjust their ramp lengths and heights to fit shorter boulevards. Existing maps and legacy layouts keep their original crossings.
- On dry rectangular METROPOLIS maps with HEAVY overpasses, the boulevard can now rise over the main avenue. Both ramps must fit clear of cross streets. Existing structures and roads away from the span no longer block it. Maps with roundabouts keep the surface crossing.
- **City Generator** shows the current step and completed work during Generate and Regenerate. If a step fails, its error stays visible until the next run.
- METROPOLIS can now place 14 more parking garage designs, from compact lift towers to large terminals with spiral ramps. Each garage faces a street and moves as one group.
- METROPOLIS can place standalone West Deck garages with Open Courts off. Garage Density controls how often suitable sites are checked. Results count standalone garages separately from Garage Court and let you locate each one.
- CITY_GENERATOR now remembers a separate Garage Density preference under Parking Options. It starts at 25% and is reserved for future standalone garages. Garage Court and street lots are unchanged.
- METROPOLIS now shows where details landed after generation. Select a count to cycle through sites overhead. Empty results include tips about density, available space and custom models.
- **Settings in the CHARACTER_SHEET tab.** The sheet opened in its own tab has a ⚙ at its top left with THEME, FONT and TEXT SIZE, the same three as SYSTEM_INFO. A change in either place shows in the other straight away, and both are kept on your account.
- **Your own text size.** SYSTEM_INFO has a TEXT SIZE setting under FONT: 90%, 100%, 110%, 125% or 150%. Every window and the sidebar's panels grow together, text, boxes and buttons alike, and the "?" tips with them; the map and the icons down the side stay as they are. A window that would grow past the screen stays on it and scrolls inside instead. It is kept like the theme, in your browser and on your account, and an open CHARACTER_SHEET tab follows it.
- **Your own font.** SYSTEM_INFO has a FONT setting under THEME. THE THEME'S keeps things as they are; PLAIN MONO, READABLE and DYSLEXIA FRIENDLY (OpenDyslexic, shipped with the app) change every window's text; and ON THIS COMPUTER lists the common fonts your computer has, such as Arial, Verdana or Georgia. It is kept like the theme, in your browser and on your account, so it follows you to another computer, and an open CHARACTER_SHEET tab follows it. A font your other computer hasn't falls back to the theme's.
- **A TYPE column on ACTIONS.** In a game with damage types, weapons, other things that do damage, and spells each show a TYPE column beside DAMAGE: the icon of each damage type the line does, its name when you hover over it, and a dash for none. The DAMAGE button then shows just the dice. When the sheet is too narrow and DAMAGE folds under the line, TYPE folds with it and the icon stays in the button, also named when hovered.
- **Conditions that stop actions.** Each condition in CONDITIONS has a STOPS row, shown once KINDS OF ACTION is on: EVERY KIND, some kinds, or none. STUNNED and UNCONSCIOUS stop every kind to start, and a GM can change that. While one is on a character, ACTIONS says what it stops ("STUNNED: NO ACTION OR BONUS ACTION UNTIL IT ENDS"), the stopped kinds' pips are crossed out on the sheet and in INITIATIVE.EXE, and the lines that take them are dimmed and tagged STOPPED. Nothing is held back: a stopped thing can still be pressed, ticks no pip, and the log says so, as "Kes used Cutlass · while STUNNED".
- **THIS TURN in INITIATIVE.EXE:** each combatant's row shows small pips beside their name, a square for each action left in its kind's color and first letter, hollow once used, kept up to date as they act. The GM sees everyone's; a player sees their own, or every character's where the RULE LIBRARY's KINDS OF ACTION says PLAYERS SEE EACH OTHER'S PIPS; never an NPC's.
- **THIS TURN ticks itself:** in a fight, pressing HIT, DAMAGE, CAST, FIRE, USE or HEAL on ACTIONS ticks what that thing takes, once a turn for each thing, so a HIT and its DAMAGE, or two swings of the same sword, take one ACTION; RELOAD ticks what it takes. It never stops a button, and a pip can still be ticked or taken back by hand: one taken back is used by the next thing pressed, the same sword again included.
- **THIS TURN on ACTIONS:** in a fight, a pip under each kind of action for each one the character has a turn, in its color with its first letter, as many as the kind's count works out to on them. Tick one when it is used, or take it back; it never stops anything. The initiative tracker gives each back at the start of the character's own turn, or of the round for a kind that comes back then, and its END takes THIS TURN off. Joining a fight puts a character in it straight away. On the RULE LIBRARY, examples under the kinds show what A TURN's formula can do: a second action from a level, for one class, or from a stat a feature, feat or item adds to.
- A spell, potion, weapon or any other item's ✎ now asks all the builder does: what it does in WORDS, its marks (RITUAL, CONCENTRATION), the materials it needs and who its healing heals. One written by hand works as the game's own: its cast takes its materials, its healing can be SPLIT, and what it does shows under it on ACTIONS. One of the game's, changed, is UNIQUE until put back.
- **Change a spell in the book.** Every spell in SPELLBOOK.EXE has a ✎, and so has each on ACTIONS, opening the card the rest of the gear has; + SPELL in the book writes in one of your own, which is prepared, counted and cast from a slot at its own LEVEL like any other (marked WRITTEN BY HAND), its SAVE against your class's DC unless you type one in, and a spell put away in the STASH is still listed there. A spell you change is marked UNIQUE, with what it was and who changed it: the original changing never changes what you made your own, and THE ITEM'S puts it back.
- **ACTIONS, a new tab on the sheet:** everything a character can act with in one place, in games made in the builder. ATTACKS and ITEMS are the gear they have equipped (READIED, worn, attuned or installed) that has something to press: HIT, DAMAGE, FIRE, RELOAD, a potion's HEALING; SPELLS are CASTING and every spell they can cast now, under CANTRIPS, 1ST LEVEL and so on with the slots left at each, each with its HIT, DAMAGE and CAST, what it does in two lines (a click for the rest), and a SAVE button that puts its save in the log; USES are features with uses, healing or a kind of action; MOVES are the game's; CHECKS are every field with a roll. Each says what it takes of a turn, in its kind's color, and buttons kept at the top show one kind alone: every BONUS ACTION, say, a gun under its RELOAD's too. A spell, weapon or item's ✎ says what it TAKES as well, so one written by hand can be a BONUS ACTION; changed from the item's, it is UNIQUE. It is on SHEET.EXE, the CHARACTER_SHEET tab, TRY IT and an NPC's sheet alike.
- **Moves anyone can make.** Another card in the RULE LIBRARY, off to start: DASH, DODGE, HELP and the like, in your game's own words, each with the kind of action it takes. Start from A FANTASY GAME's seven or write your own. Every character has them to read on the ACTIONS tab.
- **Kinds of action have a color**, picked by the GM, for their tags on a sheet and their pips in the initiative tracker.
- **RELOAD can take an action.** Where a type of item reloads from what is carried, ITEMS now asks what its RELOAD TAKES: NONE, or one of your kinds.
- **Kinds of action, for games with turns.** A new card in the RULE LIBRARY, off to start, names what a turn is made of: ACTION, BONUS ACTION and REACTION, or whatever your game calls them, with how many a character has each turn and when they come back. Each item type, item, spell and feature can then say which it TAKES, and how many; everything starts at NONE. TAKES is also a column in the ITEMS and CHOICES files of a game that has them. Each shows as a tag on the sheet's ACTIONS tab.
- **Try your game's magic before publishing it.** Spells can be CAST on TRY IT, paid from the draft's own slots or points, with their HIT, DAMAGE and HEALING rolled as at the table. With ATTACK IT on, the NPC takes the spell, and a HIT that misses stops there.
  - **Healing has someone to go to:** two made-up allies, one hurt and one down, whose health you can type. HEAL in the dice tray sends a healing spell, potion or feature to one, to each, or split between them, as at the table. AS THE GM, the NPC can be healed too.
  - **REFILL POOLS** in THE GM'S HAND gives every slot and point back, so you can keep casting without a rest.
- **Shared spell slots for multiclass casters.** A Mage/Priest used to have two separate sets of slots, each as small as a low-level caster's. With SHARED SPELL SLOTS on, a new card in the RULE LIBRARY, their casting levels add up and they draw on one set, as in D&D. It is off in every game until the GM switches it on.
  - **The table** on the card says how many slots each casting level has. It starts as a full caster's, and every number can be changed, as can its name and the rests that refill it.
  - **How much a class counts** is set on its CASTING POOL: ALL ITS LEVELS, HALF, HALF ROUNDED UP, A THIRD, or NOT SHARED. The HALF CASTER preset counts half. Pools of points like MANA can share too: their points add up.
  - **What stays the same:** a character with one casting class keeps its own slots, PACT MAGIC stays separate, and each class keeps its own SPELL HIT, SAVE DC and spells. Slots already spent stay spent when someone takes a second casting class.
- **Shops sell spells to those who can use them.** A spell outside a character's classes stays on the shelf, faint, saying why: PRIEST ONLY. One already in their book says IN YOUR BOOK, as a book keeps one of each. One too high for any slot they have is sold with a warning, NO SLOT THAT HIGH YET. A FOR ME switch leaves only what they can buy. The GM can still give anyone any spell. Give spells a PRICE and their type a shop under SOLD AT to put them on sale.
- **BUY BACK: whether shops buy something back,** set on an item type and, where one item differs, on the item. Spells start off and everything else on, so only spells change. A spell learned from a class is never bought back. Item files read and write it as a BUY BACK column.
- **REFILL POOLS on the GAME tab,** beside REFILL LUCK under RESTS: every player's spell slots and points back at once, without a rest. Rests refill them as before.

Mixed METROPOLIS cities can now use Twin Rivers, Union Square and Cascade Works campus layouts. In CUSTOM_STRUCT, assign a saved CUSTOM structure to Headquarters, Office, Storefront or Service Building. Re-save the same root to update the design. Roles stay in this browser and generated copies use the current theme.
Open Courts in METROPOLIS Details adds Market, Garden and Garage layouts around pedestrian paths. Choose any combination for mixed cities with roads. Garage Court requires Parking. Collapse the layout list to see the active choices without changing them.
METROPOLIS now draws service alleys with pavement and edge lines. The Alleys checkbox works independently of Parking. Generation reports paved lanes separately from parking areas.
Architecture II adds 42 designs to the premade structure editor and mixes them into eligible METROPOLIS lots with Mixed zoning and roads enabled. The catalog includes street-facing apartments, corner buildings, corporate towers, stations and public buildings.
The CITY tab now lets the GM turn off Mesh Lines to see building outlines without triangle seams. Connected players share the change.
MIXED METROPOLIS now offers CAMPUS INFILL. Set a limit of one to three satellite buildings per corporate campus to add offices, service bays and studios along clear streets. The default is off.
In MIXED METROPOLIS, TERRACES lets you add light posts, raised gardens or a gatehouse and shelter to reserved tower entrances. Open courts remain the default. All levels leave the middle clear for tokens.
MIXED METROPOLIS offers optional PARKING. Adjust STREET LOT DENSITY from alley spaces only to checking every block for a street-access lot. Marked bays and parked cars leave the original buildings and streets in place.
In MIXED METROPOLIS, suitable blocks that previously had one deep row of homes or shops now have two rows with varied frontages. A seven-unit service alley between them connects the side streets. Existing maps stay unchanged.
MIXED METROPOLIS can place Helix Bank, Sky Court and Relay 09 on landmark sites or in miniature on suitable roundabout islands. Each design appears at most once per generation. The original landmark and island styles remain available.
MIXED METROPOLIS adds cross docks, textile mills, foundries and substations alongside the ten original industrial styles. Suitable industrial sites near large water bodies can host cargo gantries and grain terminals. Existing maps and manual style choices stay unchanged.
MIXED METROPOLIS adds six street-facing commercial buildings, including a cinema, a market arcade and a diner. Wider streets attract more shops. Existing maps and manual market styles stay unchanged.
MIXED METROPOLIS adds six residential designs alongside the ten original apartment styles. New homes face nearby streets, with row houses, terraces, balcony towers, garden courts, split blocks and lofts selected to fit the site.
MIXED METROPOLIS combines the 11 original corporate styles and 12 new designs on ordinary sites and campuses. The generator considers lot proportions, land value and nearby buildings when choosing a design. Saved maps and manual style choices stay unchanged.
Reserved corporate sites in newly generated MIXED METROPOLIS maps now feature linked towers, stepped high-rises and broad crowns above shared podiums. Existing maps keep their buildings.
METROPOLIS with MIXED zoning can now reserve up to four whole blocks for corporate buildings with open plazas facing the street. Sites without enough clear space keep their ordinary lots. Regeneration can change buildings, parks and ponds. Existing maps are unchanged.
The city generator offers METROPOLIS under LAYOUT. The boulevard runs straight half the time and diagonally in either direction a quarter of the time each. It meets a main avenue, with short street-facing lots and larger blocks.
- **Healing spells, potions and class features heal people.** Cast a healing spell and roll it, and its line in the dice tray has HEAL ▾: pick who it heals, with everyone's health beside them, and it applies at once. Whoever rolled it can send it, to any player's character or friendly NPC; the GM can too, and to enemies. The healing never goes past someone's maximum, and someone who is down comes back up with their failed saves cleared. The dead can't be picked.
  - **In the builder**, item types have a new HEALING kind of column (the SPELL and CONSUMABLE presets come with one), and each item says who it heals: ONE person, EACH of them in full, or SPLIT BETWEEN THEM, with an amount typed for each and what's left kept on the line for later. AT HIGHER LEVELS adds to healing as it does to damage. A DICE column you already use for healing needs changing to HEALING to get this.
  - **Potions:** USE spends one and rolls its healing.
  - **Class features:** a feature can have HEALS on, for a Second Wind that rolls dice and spends a use, or a Lay on Hands whose uses are the healing, given out a few points at a time.
  - Item files read and write a HEALS column: one, each or split.
- **NPCs gain health and rest like players.** Raising an NPC's level, picking something that adds max HP, or changing a stat its health is worked out from now raises the max HP of every token on its sheet by the same amount, and each keeps the damage it has taken: a goblin on 4 of 10 that gains 5 is on 9 of 15. One at 0 stays down, and health you set by hand is only ever moved, never replaced. Rests, recovery dice and what each level gained now work on an NPC's sheet too. A rest heals the token you opened the sheet from; opened from the NPC library with several tokens on it, it asks which of them. Spell slots and uses belong to the sheet, so they come back once for all of them. Rests and recovery dice on an NPC are the GM's, also for one given to a player.
- **An NPC's sheet works like a player's, part two: casting.** CAST works on an NPC's sheet as on a player's: from its slots or points, the log by the NPC's name, then its hit and damage. An NPC opened from the library, with no token on the map, can now roll too.
- **A player can play an NPC the GM gives them.** With PLAYER_CONTROL on a friendly NPC, its sheet used to be read-only but for its dice. The player can now FIRE and RELOAD, WEAR, ATTUNE and PREPARE, CAST, spend its slots and tick what its features use, by the same rules as their own character, and its rolls show worked out (+5) instead of as formulas. What the NPC is stays the GM's: its classes, levels, numbers and what it carries. Never an enemy's. An NPC already shared for its movement is shared for this too: PLAYER_CONTROL now says so, and REVOKE takes it back.
- **An NPC's sheet works like a player's, part one:** the GM can give an NPC classes, feats and anything else from CHOICES, with its levels, and tick what its features use; its gear can be worn, attuned and installed, fired and reloaded. Everything those change is worked out on it as on a player's sheet. What the GM opens is the same sheet as before, with its buttons working. Casting, rests and health per level come next. An NPC never needs to meet a requirement: the GM adds it anyway. In a game whose NPCs have a layout of their own, its CHOICES and GEAR sections now know the game's lists and items.
- **Each casting pool's HIT and DC on the CASTING band (9d6e3b):** SPELL SLOTS now reads HIT +5 · DC 13 beside its slots, worked out on the character, with the formula on hover. A character with two casting classes sees each one's.
- **A spell rolls with its caster's class, on the sheet (9d6e3a):** a spell set to CLASS HIT shows its worked-out bonus on its line in GEAR, like a weapon's (+13), and its "?" says whose it is: MAGE'S SPELL HIT + 8, or for a Mage-Bard, BARD'S SPELL HIT, higher than MAGE'S. CAST rolls it, then the damage, and the log names the class. Someone with no casting class sees NO CASTING CLASS beside it and rolls 1d20, for the GM to judge. A spell with a DC says it on its SAVE: MIGHT · DC 13. The same in SHEET.EXE, the sheet's own tab, the GM's view, TRY IT and SPELLBOOK.EXE. A HIT typed on a character's own line is that line's, over the class's.
- **Each spell says whether it rolls to hit, and with what, in the builder (9d6e2b):** on ITEMS, a spell's HIT has two switches, one on at a time. CLASS HIT uses the SPELL HIT of its caster's class, so one spell is cast with Wits by a Mage and Charm by a Bard, plus a MODIFIER you can add (+8 for something special). OWN HIT opens the box it always had, for a formula of its own; off, what you wrote is kept but not used. Both off, it rolls no attack. Its SAVE works the same way, with CLASS DC (and a DC MODIFIER) or OWN DC, and CLASS DC turns on by itself when you write a spell's SAVE in a game whose classes have one. Under each, words say what it comes to for each class on its list, and which class still needs one. Spells with a HIT already typed keep it, as their OWN HIT. The sheet shows it all next.
- **A class says what its spells roll to hit, in the builder (9d6e2a):** on CHOICES, a class's CASTING POOL has two new boxes under PREPARES SPELLS: SPELL HIT (like 1d20 + @int_mod + @prof) and SAVE DC (like 8 + @int_mod + @prof), so a Mage casts with Wits and a Bard with Charm, each said once. Both are said in words as they are typed, and picking a preset or another shape keeps them. Choosing which spells use them comes next.
- **− and + on GEAR lines (9d6d3c):** change how many of something you carry in one click, without opening it: − and + sit on each line's second row, beside where it is carried and ✎, with room between them so a stray click lands nowhere. − on the last one asks first: TAKE OFF THE LAST? REMOVE · KEEP. Spells and installed items have none.
- **A spell's materials on the sheet (9d6d3b):** on GEAR, a spell that needs items says so under its line: "MATERIALS Sulfur Pinch ×1 ✓ (HAS 2) · USED", red with ✗ when too few are carried. Beside CAST, a **USE** box: ticked, each cast takes what the spell uses off your gear; it stays ticked for that spell, on any device. With none to take it can't be changed and says what you have, and the spell still casts. SPELLBOOK.EXE lists the materials too.
- **Make an item from a spell's MATERIALS (9d6d2b):** type a name no item has and pick **+ MAKE IT** under the list. The item is made (of the game's first type that isn't spells, in the shops, its price asked for), added to the spell, and opened right there with all its fields, so you can fill it in without leaving the spell. DONE folds it; TAKE IT BACK unmakes it. The ✎ on any item a spell needs opens that item there too.
- **Material components in the builder (9d6d2a):** an item type can have an ITEMS NEEDED column, and the SPELL preset now has one called MATERIALS. On a spell, type in its box to find the game's other items (Enter takes the first, or click one), then set how many and turn USED on where casting takes them. Up to 10 items each. Deleting an item takes it off anything that needed it. Making a new item right from the box comes next.
- **A save spell at a target:** attack an NPC, then CAST a spell with a SAVE and no HIT, and the cast answers the attack: its damage goes to that NPC and waits for the GM. Under it, in the dice tray and on the NPC's HEALTH, the GM gets ALL · 6, HALF · 3 and NONE, each with what the NPC would take after its resistances, to press once the table has rolled the save. The attack box now says a spell may answer it.
- **CAST rolls a spell's HIT first:** a spell with a HIT (a DICE column called HIT, as the SPELL preset makes) rolls it when cast, then its DAMAGE. When an attack is waiting (a player's own ATTACK on an NPC, or the GM's ATTACK IT) and the HIT misses, it stops there, as a weapon's attack does; with no attack waiting, both are rolled and the table reads them.
- **A spell's details on the sheet:** on GEAR and in SPELLBOOK.EXE a spell shows its RITUAL or CONCENTRATION beside its name, and its SAVE and AT HIGHER LEVELS ("+1d6 PER LEVEL") on its line, so you know before you cast. Cast from a higher slot and its DAMAGE adds the extra dice by itself; the roll history's cast line says how much higher, its marks and its SAVE's words.
- **A spell's details in the builder:** on ITEMS → TYPES a column can be PER LEVEL ABOVE (dice added to DAMAGE for each level a spell is cast higher, on a type of spells) or MARK (on or off on each item, its name a tag, like RITUAL). The SPELL preset now makes HIT, SAVE, AT HIGHER LEVELS, RITUAL and CONCENTRATION, all empty: delete what your game doesn't use. On a spell, a MARK is a switch and AT HIGHER LEVELS a dice box.
- **LEARNS SPELLS in the builder:** a feature or an improvement on LEVELS can teach spells. Pick how: PICK A NUMBER (the player chooses that many) or THE WHOLE LIST (every spell on it, nothing to pick). Then set how many, whose lists (classes and subclasses, or its own class's), which spell levels (the highest can grow with a formula), how many may change at a level up (ANY, UP TO a number, NONE), and ALWAYS PREPARED. A line under it says what it does in words. A list on CHOICES can be set ITS OPTIONS HAVE SPELL LISTS, so domains or circles have spells of their own.
- **Classes that know their whole spell list** (9d4b3): such a class has nothing to pick, every spell of its list it can cast is in its book, the next level's as it rises, and CHOICES says so. Spells a feature gives **ALWAYS PREPARED**, a War Domain's, are marked with its name on GEAR and in SPELLBOOK.EXE, ready to cast without preparing and not counted against PREPARED.
- **Changing spells at LEVEL UP** (9d4b2b): LEVEL_UP.EXE has a **SPELLS** step when a class's spells can change or new ones come with the level. Each spell feature shows its whole list ticked, with each spell's words and the next level's spells faint: untick one to give it up, tick another to learn it, then **KEEP MY SPELLS** or **CONFIRM THESE CHANGES**. FINISH waits for the confirm. A class set to change none, with nothing new to learn, skips the step.
- **Learning spells** (9d4b1): under a class feature that teaches spells, a picker in the character creator and on the sheet's CHOICES: how many are learned of how many, FIND, a level filter, LEARN, and the next level's spells shown faint with when they open. A spell learned is written into the book on GEAR. While making a character a player can take one back; the creator's NEXT waits until every spell is learned. Afterwards CHOICES says what each feature taught.
- A spell too high for any of a character's casting pools (a 3rd-level spell with only 1st-level slots) stays in the book, faint and marked **3RD LEVEL: NO SLOT THAT HIGH YET**; a player can't PREPARE it (the server refuses too), the GM can PREPARE ANYWAY, and CAST says a rest won't help (9d3d).
- **SPELLBOOK.EXE** (9d3d): **SPELLBOOK ▸** on GEAR opens a character's book of spells, a folder for each spell level (CANTRIPS, 1ST, 2ND…), FIND across them all, and the PREPARED meter. PREPARE and UNPREPARE from the book at any time; when every slot is taken a player is told to unprepare one first, and the GM, opening a player's sheet, can PREPARE ANYWAY. In SHEET.EXE and the CHARACTER_SHEET tab alike.
- **Spells on the sheet** (9d3c): on GEAR, a **CASTING** band shows each casting pool the character has, slots as pips by level, and the rest that brings it back. A spell's line has **PREPARE** in place of WEAR (PREPARED · UNPREPARE once it is, the GM's PREPARE ANYWAY when every slot is taken), and **CAST** once it is prepared or always ready. A cantrip casts for nothing; any other spell asks which pool pays, offering only those that can. The cast goes in the log, then the spell's DAMAGE is rolled. In SHEET.EXE and the CHARACTER_SHEET tab alike.
- **ITEMS IMPORT for a spell list (9d3b2; approved mockup magic-pools).** IMPORT on ITEMS can hand out its files for ALL TYPES or one type alone: DOWNLOAD EXAMPLE and DOWNLOAD THIS LIST then hold just that type, named for it (`testfall-spells.csv`). COPY EXAMPLE TEXT copies the example, to paste wherever it is easiest to fill in. A type of spells is told what LEVEL and COST mean, and a change to CLASSES shows the classes by name.
- **Spells in the builder (9d3b1; approved mockup spells-at-the-table).** On ITEMS → TYPES, a type can be spells: CAST FROM THE CASTING POOLS, and PREPARED IN one of the game's slots (or NOT PREPARED: ALWAYS READY). A new kind of column, CLASSES, ticks several of the game's classes on each item. The SPELL preset is now LEVEL, COST, CLASSES, RANGE and DAMAGE, cast from the pools (its old CHARGES went: a wand is an item with uses). A class's casting pool on CHOICES has THIS CLASS PREPARES. The ITEMS downloads write CLASSES by name, with ; between, and read back unchanged.
- **A slot counted by a formula (9d2b; approved mockup magic-pools).** On ITEMS, SLOTS & INSTALLS, EACH CHARACTER HAS is now a formula box: a number as before (ATTUNED, 3), or a formula read on each character's sheet, such as PREPARED at `@int_mod + @wizard_level`. The GEAR tab's counter shows what it comes to for that character, and the GM's own number for one character still wins.
- **A CASTING POOL on a feature (9d2a).** On CHOICES (or ITEMS), a feature can now have a casting pool: what a class's magic is cast from. Turn on HAS A CASTING POOL, pick a preset (FULL CASTER, HALF CASTER, PACT MAGIC or MANA, sized by that class's level) or build one: its name, its shape (slots BY SPELL LEVEL, slots all at ONE LEVEL, or POINTS) with a formula for each size, which rests refill it and how much (ALL, HALF, or BY an amount, dice allowed). A class without one has no magic. The sheet's pools and casting come next. A CHOICES or ITEMS file that changes a feature keeps its pool, and says so.
- **AT START on a list of ANY.** A list a character can take any number of, like Feats, now has AT START on the builder's CHOICES page: how many a new character may take while being made (1 for D&D 2024's one feat at level 1, 0 for none). Left blank, there is no limit, as before. After that, more come where a feature opens the list, or from the GM, and the GM can always pick past it.
- **IT HITS BACK on TRY IT.** The NPC made on TRY IT attacks the character: its TO HIT (starting from a value its tier calls Attack) on 1d20 against the character's AC, then its DAMAGE through the character's resistances and conditions, under APPLY DAMAGE: into HEALTH at once, waiting with APPLY and DISMISS, or only said. Hit until down, the DYING box and death saves take over.
- **APPLY DAMAGE on TRY IT.** THE TABLE on TRY IT has APPLY DAMAGE, starting as the draft's DAMAGE TYPES says, wherever the draft has NPCs to fight. AUTO takes ATTACK IT's hit off the NPC at once; CONFIRM keeps it waiting on the NPC with APPLY and DISMISS, as a hit waits on a token's HEALTH at the table; OFF only says it.
- **ATTACK IT on TRY IT.** The NPC made on TRY IT is now something to hit: its HP, and resistances given it by hand as the GM gives an NPC's at the table. ATTACK IT takes the sheet's next roll (a roll, or a gear line's HIT) against its DEFENSE, HIT or MISS; a HIT's DAMAGE from the gear is worked out through what it resists and taken off its HP, each step in the TRY IT LOG.
- **TRY IT's THE TABLE switches.** Beside RULES on TRY IT, the GM's switches from the GAME tab, tried without changing the table: CONDITION MODIFIERS, TURN EFFECTS, SHOW ENCUMBRANCE and PLAYERS CHANGE GEAR, each where the draft has something for it, all on to start. Off, each does what it does at the table: conditions only remind, turns roll nothing, CARRYING hides, and AS THE PLAYER the gear's columns are the GM's.
- **STABLE MEANS.** WHEN HEALTH RUNS OUT on the RULE LIBRARY takes the GM's own words for what stable means in their game ("Unconscious at 0 HP. Back with 1 HP after 1d4 hours."), shown in the DYING box once a character is stable, for the table to do by hand.
- **TRY IT's character can go down.** Where the draft has a dying rule (DEATH SAVES), TRY IT's character goes down at 0 as a player's does at the table: the sheet's DYING box shows on its vitals strip, DEATH SAVE rolls into TRY IT's dice tray, a hit while down and healing back up count as they do in play, and in a TURNS fight its turn brings the save due.
- **TRY IT runs turns.** A TURNS panel on TRY IT: BEGIN, then NEXT TURN and END OF ROUND, with the round and turn shown. Each does to the TRY IT character what the initiative tracker does to a token at the table: each condition's EACH TURN is rolled (into TRY IT's dice tray, its HP changed), one that ends at the end of its next turn comes off, numbers lowered at the end of a turn go down, and at END OF ROUND conditions that last rounds count one down. A condition's rounds left now show in THE GM'S HAND.
- **TEST ROLL with a condition's number.** On STATS & RULES' ROLLS tab, TEST ROLL now offers a condition with a number, like Exhaustion with ALL ROLLS −2 × its number, as a switch with − and + to pick the number tried (from 1 to its most): "EXH 3 · ALL ROLLS −2 × 3", worked out by the server as at the table.
- **TURN INTO AN IMPROVEMENT.** A system made before improvements, with the same Ability Score Improvement typed into each class at each level, can gather them: TURN INTO AN IMPROVEMENT on one of them finds every copy with the same name and points in every class, says what it will do and which it leaves (another increase, or more than an increase), and makes one improvement on LEVELS with each class's levels. Characters keep every point spent and feat picked: nothing on their sheets changes.
- **Improvements at the table.** LEVEL UP asks for an improvement at each of its levels and says which time it is (Soldier 4 · 1 OF 5). The sheet keeps each time on its own line, named by its level (· LV 4), with what its points were spent on or that they wait, and NEXT names the one to come. Improvements every character has, by character level, are under IMPROVEMENTS on the sheet, their picks made under each.
- **Improvements in CHOICES' files.** A class list's DOWNLOAD EXAMPLE and DOWNLOAD THIS LIST have an improvements column where LEVELS has one ON EACH CLASS, and IMPORT reads it: "Ability Score Improvement: 4 8 12 16 19; Talent: every 2 from 2". A dash takes a class's away; a line with a name or levels it can't read is skipped and said.
- **Improvements on LEVELS.** Make an Ability Score Improvement, boosts or a talent once, under MAX HEALTH: what it gives (points to stats, a pick from one of your lists like Feats or Styles, or points with a pick instead), and where its levels are set. ON EACH CLASS: each class on CHOICES has a row under HIT DIE for its levels, listed (4, 6, 8, 12…) or every so many from one, with a strip showing where it lands. ONE FOR ALL: by character level, set right there. No more copying the same feature into every class at every level. Characters get them at the table in the next update.
- **Change a condition's number at the table (8d3b).** Open its chip in HEALTH (or on the sheet) and use − and +: + stops at the most, − to 0 takes it off. Putting on a condition with a number asks HOW MANY first. Every change is said in the dice log for everyone ("MIRA · EXHAUSTION 1 → 2"), with what AT THE MOST does when it gets there.
- **A condition's number at the table (8d3a).** A condition with a number shows it on its chip (EXH 2) in HEALTH and on the sheet, and in the corner of its icon on the map, for everyone. Opened, the chip says its name with the number, the words written for that number, and its modifiers with the number put in (SPEED ADD −5 × 2), named as your system names them.
- **Presets for conditions with a number (8d2b).** EXHAUSTION as D&D 5E 2014 and 2024 have it, and FRIGHTENED, CLUMSY and DRAINED as PF2E does, put in at a click and fitted to your system: its long rest, its own Dead, its Speed, Dexterity and Max HP. Whatever your system hasn't got is said under the buttons, for you to add. One that changes a stat turns its modifiers APPLIED, so the sheet's number follows it.
- **Conditions with a number, in the builder (8d2a).** A condition can have A NUMBER, like Exhaustion 1 to 6: it goes on at PUT ON AT, stops at THE MOST (which can put another condition on, or say words in the log), adds or keeps the higher when got again, and is lowered by the rests you pick or at the end of its turn, coming off at 0. Words can be written for each number, and its modifiers read the number as @value, ALL ROLLS too (−2 × @value). At the table it shows in a coming piece.
- **A weapon's HIT from the sheet answers a waiting attack.** After MELEE or RANGED on a token, rolling a weapon's HIT from the sheet's GEAR (one d20 and what is added, shown as +n) now counts as the attack's roll, as a d20 in DICE_ROLLER does: HIT or MISS against the target, the log saying so, and on a HIT that weapon's DAMAGE reaching the target. Attacking AS an NPC, roll that NPC's HIT. The attack box says so: ROLL A d20 BELOW, OR A WEAPON'S HIT ON YOUR (or ITS) CHARACTER SHEET'S GEAR.
- **A blinking ! above a token while a hit waits.** Under APPLY DAMAGE · CONFIRM, a token with a hit waiting shows a red ! box first in its row of condition icons, blinking once a second (lit and still for anyone whose system asks for less motion). Only those who may apply it see it: the GM on every token, a player on their own character and the NPCs given them. Click it to open that token's HEALTH at its waiting hits; applied or dismissed, it goes.
- **APPLY a waiting hit from the dice tray.** Under APPLY DAMAGE · CONFIRM, a hit's line in the dice tray now has APPLY and DISMISS for whoever may apply it (the GM any, a player their own character's or an NPC given them), so nobody has to open the token's HEALTH. The line then says APPLIED or DISMISSED; applied elsewhere, its buttons go.
- **Luck at the table.** In a game made in the builder with LUCK on, the character sheet (SHEET.EXE and its own tab alike) shows the points: click them to set some aside, and the next roll from the sheet spends them, +1 or a die each, the roll saying so in the tray. A roll luck isn't on keeps them set aside. Points set aside are drawn as rings, so they aren't told apart by color alone. The GM's GAME tab has REFILL LUCK under RESTS, putting every player's character back to their most; the rests ticked on the card refill it too.
- **LUCK on RULE LIBRARY.** Switch it on (the same switch as LUCK on PARTS, which now works) and say what it is called, the most a character has (a number or a formula, as your own LUCK stat), whether each point adds +1 or a die, whether it works on every roll or only the ones you tick, and which rests refill it. Presets: CYBERPUNK RED (LUCK, +1 a point, every roll, back at the end of a session) and A DICE POOL GAME (EDGE, a die a point, back at the end of a scene). Spending it from the sheet comes next.
- **STABILIZE at the table.** When a character is dying in a game whose WHEN HEALTH RUNS OUT has STABILIZE, anyone else at the table can try to bring them back from the token's HEALTH window: a player sees YOUR HEAL VS 8 + TURNS (or the game's own words) and STABILIZE, rolled as their own character and said in everyone's tray. The GM picks who helps (HELPED BY, anyone in that scene) and stabilizes as them, or says STABLE or DEAD by hand.
- **STABILIZE on RULE LIBRARY's WHEN HEALTH RUNS OUT card.** Say how someone else brings a dying character back: the field the helper rolls from their own sheet (and which of its rolls), what it must reach (a number, or a formula with @turns for how long they've been down), whether they are then STABLE at 0 or BACK WITH 1 HP, a condition they get after, and whether going down again with it on is death at once. The presets fill it in where your game has the field and condition by name: D&D 5E's MEDICINE vs 10, CYBERPUNK RED's FIRST AID vs 15, CITIES WITHOUT NUMBER's HEAL vs 8 + TURNS, back with 1 HP and FRAIL. With none, the GM says STABLE or DEAD by hand. Any heal above 0 still brings a downed character back, a potion or a spell from anyone included, and the card and the sheet now say so.
- **Dying at the table, in a game made in the builder.** When a character's health runs out in a game with WHEN HEALTH RUNS OUT switched on, a DYING box (with the game's own word) appears under the vitals box, on SHEET.EXE and the sheet's own tab alike: where the saves and failures stand, or the turns left, and a DEATH SAVE button that rolls on the server and says the roll in the tray. In a fight it lights up on their turn, and the tray reminds them. The GM has A TURN GOES BY for a game that counts turns out of a fight, and the same box in a token's HEALTH window for an NPC. Anyone else looking at the token sees only the word, never the count. Healed above 0, it is gone.
- **RULE LIBRARY, a new page in the System Builder, with WHEN HEALTH RUNS OUT.** Rules the app already knows, for a GM to switch on and fill in. Its first card is death saves: switch it on (the same switch as DEATH SAVES on PARTS, which now works), pick a preset named after a game (D&D 5E, CYBERPUNK RED, CITIES WITHOUT NUMBER, NO ROLL), then change anything: what the sheet says, how it goes (saves counted, one fail is death, turns left, no roll), the save's dice and what they must beat, the successes and failures, how much harder each save gets, what a natural does, the turns left, what a hit does to someone already down, and whether friendly or enemy NPCs go down too. At the table it shows from the character sheet's DYING box, coming next.
- SEND TO in the GM's dice tray (8b7b): a damage roll rolled straight from a sheet (a grenade, a spell, a weapon after the GM says it hits) now has SEND TO ▾ under its line in the GM's tray history. It opens a picker with the tokens on the map and floor the GM is looking at, a running fight's first; tick each one in the blast, FULL or HALF (it saved), and each shows what it would take, its resistances worked out. SEND takes it off each as the table applies damage (under CONFIRM it waits on the target's HEALTH), and the log says each one: "SENT BY GM · Fireball (from MIRA) → GOBLIN B · SAVED: HALF · TAKES 14 OF 28", players reading an NPC's numbers only as HIT TOTALS ON NPCS allows. SENT → under the line says where it went, and it can't go to the same token twice. Players just roll, as before.
- **Hits waiting on HEALTH under APPLY DAMAGE CONFIRM.** A hit kept under CONFIRM now shows on its target's HEALTH, right under the HP: who made it, with what, what its resistances did and what it would take, newest first, each with APPLY (with the number) and DISMISS, and APPLY ALL when two or more wait. HEALTH's tab says how many wait. A player sees and applies the hits on their own character and the NPCs they control, also in their sheet's vitals box, where more than two fold into "3 HITS WAITING ▸". Whoever made a hit but can't apply it is told how many of theirs wait and that the GM applies them, never the numbers.
- **Your gear's numbers, already worked out.** On a game made in the builder, a line of gear no longer shows its formula with a ROLL beside it ("1d20 + @str_mod + @prof + 3 [ROLL]"). It shows the sum done for your character as the button itself: +12 for a to-hit d20, 1d8+7 for damage, with each damage type's icon, and pressing it rolls it as ROLL did. The formula and what each part is on your character sit behind a small ? beside it. A formula that can't be summed that simply (10 - 1d4) keeps its words and ROLL; one that won't roll says why in its ?. The numbers follow your sheet as it changes, and an NPC's sheet shows them too for the GM. This is the first half of the gear table; the table itself comes next.
- **ATTACK AS in a game made in the builder.** MELEE or RANGED on a token now offers ATTACK AS in the DICE_ROLLER's attack box, as Cities Without Number, Cyberpunk RED and Shadowrun already had: YOU, or an NPC you may attack with. The GM gets every NPC with a sheet in the target's scene (its battle map and floor), a player the NPCs they control there. With a fight running there, its NPCs come first under IN THE FIGHT, the rest under ALSO ON THIS MAP. The d20 is then that NPC's ("Ogre (gm) rolled 1d20 … → KES · HIT"), and only damage rolled from its own sheet reaches the target. Players now see only the NPCs they control in the target's scene, in every game, and the server checks it too. Rolling straight from the sheet, with no attack started on the map, is unchanged: logged only, the GM handling health by hand.
- **APPLY DAMAGE for Cities Without Number, Cyberpunk RED and Shadowrun 6e.** HOUSE RULES on the GAME tab now has APPLY DAMAGE: AUTO, as these games always worked, or OFF. Under OFF a sheet attack still rolls and logs its hit, ending "NOT APPLIED: APPLY DAMAGE IS OFF · WOULD TAKE 4" in bold, larger text, but nothing on the target changes: no hit points, no armor ablated, no shield, soak or vehicle hit points used. The table applies it by hand. It is kept apart from a custom system's APPLY DAMAGE, so choosing one never changes the other.
- **A hit reaches its target (8b5c).** In a game made in the builder, after the map's attack says HIT, the attacker's next DAMAGE roll from a line of gear goes to that target, each part against its resistances (a Flame Tongue's fire halved on a fire-resistant NPC). Under APPLY DAMAGE AUTO it comes off the target's health, whatever the health model; under OFF or CONFIRM the log says what it would take. The GM's log says it all; players are told an NPC's resistances only as revealed, and with HIT TOTALS ON NPCS: GM ONLY (a GAME tab house rule, on to start) only that it was hit. What it took ends the line, in bold and larger: "TAKES 7 OF 10". The attack roll before it says its target and HIT or MISS, bold and larger too; the GM's also what it was against ("VS AC 13"), which players never see. A MISS, a new attack, CANCEL or a minute without one lets a hit go.
- **What a hit does, in the builder and the GAME tab (8b5b).** DAMAGE TYPES now says what RESIST, IMMUNE and VULNERABLE do to a hit: HALF, NONE, DOUBLE or WORDS ONLY, beside each word. It also has WORK IT OUT (on, or every hit taken as rolled) and APPLY DAMAGE (AUTO, CONFIRM or OFF). While a change isn't published, the page says what the table still uses. A table can overrule APPLY DAMAGE and WORK OUT RESISTANCES in the GAME tab's HOUSE RULES, the system's own choice marked (SYSTEM'S). Hits reaching their target come next.
- **REVEAL an NPC's resistances (8b4b).** In an NPC's HEALTH the GM sees which resistances and vulnerabilities players don't know yet: drawn dotted with a small GM mark. Open one to REVEAL it (or HIDE AGAIN), or REVEAL ALL at once. Players looking at that NPC see nothing until something is revealed, then only those, never where they come from. Another player's character shows its resistances to everyone, to read. Every chip now explains itself on hover, keyboard focus or a tap: what it means in this game, where it comes from, and the damage type's own words.
- **Resistances and vulnerabilities on the HEALTH window and the sheet.** Under CONDITIONS in a token's HEALTH window, and under INJURIES in the sheet's HP DETAILS ▾, two new rows show what the character resists and is vulnerable to: from its features, its items, its conditions and anything added by hand. Each chip's ring says the kind (a ring RESIST, filled IMMUNE, dashed VULNERABLE). Click one to see what it means in your game and where it comes from. + RESISTANCE adds RESIST or IMMUNE by hand, for the GM and for a player on their own character or an NPC they control; + VULNERABILITY is the GM's alone, and a player only sees VULNERABILITIES when their character has one. TAKE OFF BY HAND removes the GM's own, or a player's own.
- **MAX health set from the sheet.** Click MAX in the box under the sheet's HP bar and type a new number, as TEMP is set, for a level up or anything the game doesn't account for. It's typed in place, and HEAL then stops at the new maximum. In a game whose max health is a formula or set per level, what you type is kept as an adjustment on top, so it stays where you set it through later changes and level ups, and MAX says it on hover ("20 → 24 (adjusted +4)"). TEMP is typed in place the same way now, and the HEALTH drawer no longer has its own MAX box.
- **Resistances in the builder.** A feature on CHOICES, an item's feature on ITEMS and a condition on CONDITIONS each have a RESISTANCES row: RESIST, IMMUNE or VULNERABLE to one of your damage types, or ALL, with + RESISTANCE and ×. Each row says when it counts (from the feature's level, while the item is worn, attuned or installed, while the condition is on). A feature with one is tagged RESISTANCE, and DOWNLOAD THIS LIST notes it. The HEALTH page shows them next.
- **A weapon's damage type, picked on the sheet.** Opening a line's ✎ on the GEAR tab now shows its DAMAGE as rows, as the builder's ITEMS page does: each part its dice, with its own eˣ, and its TYPE picked from your game's damage types. + PART adds another part (starting as the column's MOST LINES ARE), × takes one away, and IN ALL says what they come to together. The item's own damage shows faint in the first box until you type over it. A DAMAGE the rows can't say the same, like a word that isn't one of your types, stays one box. On the builder's ITEMS page, each part's sample now sits under its row instead of squeezed beside its TYPE.
- **DAMAGE as rows on the ITEMS page.** An item's DAMAGE is now written a part at a time: the dice in a box with its own eˣ, the TYPE picked from your game's damage types, and + PART for another kind of hurt (a Flame Tongue's 1d8 SLASHING + 2d6 FIRE), IN ALL under them saying what they come to. A DAMAGE column gets MOST LINES ARE, the type a new item starts as. Downloaded examples write a type in, and a DAMAGE typed by hand with a word that is no type stays one box, its eˣ offering your DAMAGE TYPES.
- **A hit says its type.** An item's DAMAGE can now name the kind of hurt after its dice, "2d6 FIRE DMG", and a weapon can do several at once, "1d8 SLASHING + 2d6 FIRE". Rolled from a line of gear, the log says each part and the whole: "5 SLASHING + 9 FIRE DMG (14)". The names are your game's damage types, in any case; a word that isn't one is said as typed. It works anywhere DAMAGE is written: the builder's ITEMS page (its preview shows each part), a line's own dice on the sheet, catalogue files and ITEMS import. A picker for the type comes next.
- **DRAW a condition's icon.** A condition's picture can now be drawn on the same 16 x 16 pad as a die's symbol or a damage type, beside picking one of the drawn icons or uploading one: on the builder's CONDITIONS page, and for a built-in game's own conditions on the GAME tab. The pad shows how it will look on a chip and over a token, and the drawing is what every player sees on the chips, the map and the stream overlay. It travels in the system's file.
- **DAMAGE TYPES in the builder.** A new page after CONDITIONS lists the kinds of hurt a hit can be: 17 to start (FIRE to SLASHING on, PHYSICAL, ENERGY, KINETIC and EMP off), each with a switch, a name, an icon and a line of words, and your own with + TYPE, up to 40. An icon is one of the drawn ones (five new: a sword, an arrow, a burst, sound bars and a ray), one you upload, or one you DRAW on the 16 x 16 pad. A hit will say its type by name ("2d6 FIRE DMG"), so two types can't share one; the page says so beside the name. At the top, what RESIST, IMMUNE and VULNERABLE mean in your game. Hits and resistances use them in the pieces to come.
- **QUICK FIND and quick filters in GIVE.EXE.** GIVE.EXE's search now works like the shop's QUICK FIND and FIND on GEAR: every word you type, anywhere, in any order, so "2d8", "heavy rifle" or a type's name all find their lines. Each catalogue button says how many matches it holds, and a new THE LINE column shows each line's values in full. Pick an item type (or open a game whose only catalogue is one) and its PICK ONE columns show as buttons, ALL first, just as on a shop's shelf.
- **Quick filters on a shop's shelf.** Each PICK ONE column of an item type now shows on its shelf as a row of buttons, ALL first: press HEAVY under GRADE and only the heavy lines are left, with the line count to match. Two columns work together (HEAVY and CHROME), ALL puts a column back, and opening another shelf starts from ALL again. While QUICK FIND is listing every shelf the buttons step out of the way, and they are as you left them when you clear the box.
- **QUICK FIND in the shop, and a steadier SHOP.EXE.** The shop's box is now "Find in this shop" and matches the way FIND on GEAR does: every word you type, anywhere on a line, in any order ("2d6 pistol"). In a shop with several shelves it looks along all of them at once: each tab says how many matches it holds, and the list shows each match with its type and the whole line, ready for + CART. Clear the box and you're back on the shelf you had open. SHOP.EXE also keeps one tall, steady height now, so nothing jumps as you search, filter or change tabs.
- **A game's own shops on FEATURES, and what every shop buys.** PARTS · SHOPS now lists the shops your game made under the app's, each with its name, what it buys, an on switch and DELETE, and saying what it sells and how many buildings it is. DELETE asks once, naming those buildings; once published they go back to their ordinary type. Every shop, the app's included, can buy WHAT IT SELLS or ANYTHING, and + NEW SHOP is there too.
- **A game's own shops on the map.** BUILDING TYPE now lists the shops your game made (an Apothecary, a Fence) first, under THIS GAME'S SHOPS, then the app's under SHOPS and its other buildings under OTHER BUILDINGS, in every game. A building set to one gets a SHOP button, its window named as the game names it and selling the item types SOLD AT it. A shop that sells nothing but buys anything opens on SELL, and its BUY folder says it only buys. A building keeps another game's own shop when it is saved again.
- **SOLD AT on an item type, and + NEW SHOP.** On the builder's ITEMS page, each type now shows the game's shops as buttons, by what this game calls them: tick the kinds of shop that sell its lines, or none to have it only given. Type a name into + NEW SHOP (an Apothecary, a Fence) to make a kind of shop of your game's own, shown dashed and ticked. A type from a preset starts at its shop: WEAPON the Gun Shop, ARMOR the Armorer, CONSUMABLE the Clinic, GEAR the General Store; SPELL is sold nowhere, with a Magic Shop ready to ADD.
- **PLAYERS CHANGE GEAR.** A new switch on the GAME tab's house rules, on to start, for systems with their own item types. Switched off, only the GM changes the columns of a player's gear (a weapon's DAMAGE, a potion's HEALS): the player's card shows them but can't change them, and says "ONLY THE GM CHANGES THESE AT THIS TABLE". Players still name, count, move, add and remove their things, and the GM can always change anything.
- **UNIQUE on GEAR.** A thing changed from the item it is named after (the Cutlass made 2d8) now says UNIQUE on its line; hover it for the item's own value and who changed it, and when (a player by name, or the GM). In its card, each column made its own says UNIQUE with the item's value beside it and a THE ITEM'S button to put it back. Type unique in FIND to list them. SHEET.EXE and the sheet's own tab are the same.
- **FIND on GEAR.** A find box at the top of the sheet's GEAR tab, always there, keeps only the things that match as you type: a name, a type (GUNS), a value (2d6, 30 m) or a column (AMMO), in any case, every word somewhere on the line. Each band counts its matches and opens while you search, so nothing in a closed STASH is missed; clear it with its × or Esc and the bands are as you left them. When nothing matches, it says so. SHEET.EXE and the sheet's own tab are the same.
- **GEAR in bands.** The sheet's GEAR tab now sorts what you carry into EQUIPPED, USABLE and PACK, by each item type's ON THE SHEET, with a count on each band and what's in hand first. A fourth band, STASH, holds everything left in the stash whatever its type, and says each one's type; it starts closed. Click a band's head to close or open it, and the sheet remembers. The + buttons for adding a thing by hand sit in one row at the top, and the band it lands in opens. SHEET.EXE and the sheet's own tab are the same.
- **Where a type sits on the sheet.** Each item type on the builder's TYPES tab now has ON THE SHEET: EQUIPPED (worn or wielded), USABLE (used up or used often: potions, ammo, kits) or PACK. WEAPON and ARMOR presets start EQUIPPED, CONSUMABLE and SPELL start USABLE, and GEAR and every type you already have start in PACK.
- **EDIT CURRENT in SHOP_CATALOGUES.** A new button beside DOWNLOAD CURRENT puts what your shops sell now straight into the box, ready to change, PREVIEW and SAVE, with no file to download and upload again. If the box already has text in it, it asks before replacing it.
- **Publishing tidies the shop catalogue.** When you publish a system, any catalogue line that is now exactly one of your items, same name, price and columns, is taken out of the file, since the item sells itself. That includes lines that ADD NEW LINES TO ITEMS turned into items. The builder's publish message says how many. Lines naming an item kept out of the shops stay, so they sell again if you switch it back on.
- **Catalogue lines can become items.** In SHOP_CATALOGUES, PREVIEW now offers ADD NEW LINES TO ITEMS, off to start. Switched on, it lists what it will add and how many items your system will hold. SAVE then makes each line that isn't one of your items yet into an item: of its section's type (a shelf's lines go to your DEFAULT type), with its columns, price and words, in the shops. They go into the builder's draft and are kept once you publish; until then the catalogue line sells them. If the builder is open, it takes them in, so its next save keeps them.
- **One-of-a-kind items sell back.** An item kept out of the shops is never on a shelf, but a player can still sell one to a shop that sells its type, at the item's own price times that shop's buyback rate. A ring sells at an Armorer, never at a Gun Shop.
- **The shop catalogue knows your items.** In a game whose items sell themselves, PREVIEW in SHOP_CATALOGUES now says how many of your items are also on sale, and which lines in your file overrule one ("Pistol: overrules the item, 200 → 260 in the shops"). A line that's exactly one of your items, same price and columns, is left out, since the item already sells itself. So is a line naming an item kept out of the shops. The preview says why for each line, and SAVE leaves out the same lines.
- **PRICE and IN SHOPS in the ITEMS page's files.** In a game with item types of its own, DOWNLOAD EXAMPLE and DOWNLOAD THIS LIST have a price column (for a type without a PRICE column of its own) and an in shops column, yes or no. IMPORT reads them: write - to clear one, and a price or a yes/no that isn't one is skipped and named by its line. A list downloaded and imported back changes nothing.
- **PRICE and IN SHOPS on the ITEMS page.** In a game with item types of its own, every item has a PRICE under its TYPE. If the type has a PRICE column, that column is shown there, once. Beside it, IN SHOPS says whether the shops sell the item: switched off, it's never sold and is tagged NOT SOLD in the list, for a one-of-a-kind ring or a quest item. A new item starts IN SHOPS and asks for its price until it has one. Moving an item to another type keeps its price. A PRICE column in the ITEMS import and downloads comes next.
- **Your items sell themselves.** In a game with item types of its own, an item with a price is on sale by itself, at the shops its type is sold at, with no catalogue to upload first. If an item's type has a PRICE column of its own, that column is its price. A catalogue line with the same name as one of your items takes its place, at the catalogue's price, so you can still mark something up. An item can be kept out of the shops: it's never sold, not even from an old file, and can still be given. A player can sell one back at the shop's buyback rate. DOWNLOAD CURRENT lists your items behind a #, so uploading it back doesn't copy them. The PRICE and IN SHOPS boxes on the ITEMS page come next.
- **The shops sell your item types.** A catalogue's [GUNS] section, saved in 8a7a1, is now on sale: in a game with item types of its own, each type is a shelf of its own, named as you named it, showing its own columns (DAMAGE, AMMO and so on). For now every type is sold at the General Store; choosing which kinds of shop sell a type comes next. A gun bought there lands on the sheet as a gun with its damage and ammo, ready to roll and fire, and buying another adds one to the same line, unless the first has been changed or half fired. One can be sold back at any shop that sells its type, and GIVE.EXE now offers every type, sold anywhere or not, landing on the sheet just as a bought one does. A type named like one of the shop's own shelves, such as GEAR, takes its place: no second, empty GEAR tab.
- **Shop catalogues by item type.** In a game with item types of its own, a catalogue can have a section for each type, named as you named it: `[GUNS]`, `[gun]` or `[MELEE WEAPONS]`. Its header is the type's own columns (damage, ammo, grade and so on), each line checked the way the builder checks an item. A line that doesn't fit is left out and named, with the reason; a column left blank is kept, noted in the preview for the player to fill in. DOWNLOAD EXAMPLE shows each type's section with a sample line, DOWNLOAD CURRENT gives back what you saved with every column, and DOWNLOAD ITEMS puts each of your items in its type's section. Selling those lines in the shops comes next.
- **ROLL SAVE on the player's sheet.** When a condition asks a player to roll, such as POISONED's save at the end of their turn, a box appears right under the HP box on their sheet: POISONED · YOUR SAVE, what it rolls in plain words ("End of your turn: d20 + Con mod, 13 or more ends it."), and a ROLL SAVE button. It stays until rolled, and the roll goes to the log as the table would roll it. The GM's tracker says WAITING ON the save until then. It's the same on SHEET.EXE and the sheet's own tab, and a GM looking at the player's sheet sees KES'S SAVE and can roll it for them.
- **EACH TURN at the initiative tracker.** In a game whose conditions do something on turns, a new fight says ROUND 1 · NOT BEGUN and offers **BEGIN ROUND 1** in place of NEXT: press it once everyone has rolled, and the round's start and the first one's turn happen, then it is NEXT as usual. Games whose conditions do nothing on turns keep NEXT as before. When an NPC's condition asks for a roll, such as POISONED's save at the end of its turn, the GM gets a **ROLL · POISONED SAVE** button on that NPC's row; hover it to see what it rolls. When a player owes a roll, the tracker says WAITING ON KES'S POISONED SAVE beside NEXT, and NEXT still works. The player's own ROLL button on their sheet comes next.
- **CONDITION TURN EFFECTS on the GAME tab.** In a game where a condition has an EACH TURN, the GAME tab's house rules offer this switch, on to start. Switched off, nothing is rolled on turns: the conditions stay on the tokens as reminders and the GM rolls by hand. One that ends at the end of its next turn still comes off.
- **EACH TURN on the builder's CONDITIONS page.** A condition can now be given up to three things it does on initiative turns: WHEN (the start or end of its turn, or of the round), DOES (DAMAGE, HEAL, a ROLL TO END save, or JUST ROLL), its ROLL (a dice box that reads the sheet and shows a sample), ENDS ON for a save, CHANGES HP on its own or left for the GM to apply, and ROLLED BY the table or the player (the GM for an NPC). A line under each says it in plain words, like "POISONED: a save, d20 + Con mod, at the end of its turn, the player asked to roll; off on 13 or more". ENDS gains AT THE END OF ITS NEXT TURN. At the table the BEGIN and ROLL buttons come next.
- **Encumbrance and condition switches on the GAME tab.** HOUSE RULES now offers three switches for a custom system, each only where the system has what it switches, all on to start. SHOW ENCUMBRANCE: CARRYING at the top of GEAR, or hidden at this table. BAND CONDITIONS: a band putting its condition on the token; switched off, what the bands put on comes off at once, and switched on it goes back. APPLY CONDITION MODIFIERS: a condition marked APPLIED changing the sheet's numbers, or every condition a reminder.
- **CARRYING on GEAR.** In a system that counts encumbrance, the top of the GEAR tab now says what the character carries against what they can, as CARRYING 38 / 50 LB with its band. A meter fills to it, ticked where each band ends, green in the first band, in the warning color past it and in danger past every band. Under it are the bands in pounds (LIGHT ≤ 25 · ENCUMBERED ≤ 50 · OVERLOADED), what the band means at your table, and SLOWED ON WHILE ENCUMBERED where the band has put its condition on the token. A system with no CAN CARRY shows the number alone. The same on SHEET.EXE and the CHARACTER_SHEET tab.
- **Three new condition icons (8a5i).** Alongside the 24 drawn for CITY_NET: a SNAIL (made with SLOWED in mind), a figure bent under a pile too big to carry (for CAN'T MOVE), and a heavy PACK. Like the others they take each theme's color, and a condition can still use an uploaded picture instead.
- **What a condition does, on the sheet (8a5e3).** When a condition the GM marked APPLIED is on a character's token, the number it changes updates on their sheet, the changed value shown big in the warning color with why under it: SLOWED: Speed ×0.5 · typed 30. Clicking the number still edits what was typed. Taken off, the number goes back and the note goes. It works in any custom system, with or without picks or items.
- **A condition's modifiers in the builder (8a5e2).** On CONDITIONS, each condition has ITS MODIFIERS: A REMINDER (as before) or APPLIED, and each modifier picks its way, ADD, TIMES, SET TO or AT MOST, with the amount a number or a formula in a box with the eˣ helper. So SLOWED can be Speed TIMES 0.5. ALL ROLLS still adds a whole number. The words under the modifiers say what the choice does at the table.
- **Conditions that change a character's numbers (8a5e1).** A condition's modifier can now ADD, multiply (TIMES, so SLOWED can halve Speed), SET TO or cap (AT MOST) a stat or formula, by a number or a formula. Where the GM marks a condition APPLIED, a character whose token has it sees the number change on their sheet at once, and back when it comes off; otherwise its modifiers stay a reminder, as before. Conditions don't stack: of two changing the same number the same way, only the stronger counts. A table can keep them all as reminders. A visual change for the GM to explain, nothing enforced. The builder's boxes come next.
- **WHAT IT MEANS and a CONDITION under each encumbrance band in the builder (8a5d2).** On ITEMS · ENCUMBRANCE, each band and the word past them have a WHAT IT MEANS box ("Speed -10 ft.") and a CONDITION, NONE to start or one of your game's conditions, put on the token while a character is in that band. A condition no longer made on CONDITIONS is said gone, to pick again.
- **What an encumbrance band means, and a condition it puts on (8a5d1).** Each band, and the word past them, can say what it means ("Speed -10 ft.") and name one of your game's conditions. While a character is in that band the condition is on their token, and it comes off when they lighten their load, with a line in the dice log each time ("KES · ENCUMBERED: SLOWED ON"). The band only takes off what it put on: a Slowed the GM put on by hand stays. A table can switch band conditions off. Setting the words and conditions in the builder, and seeing them on the sheet, come next.
- **ENCUMBRANCE on the builder's ITEMS page (8a5c).** A fourth tab on ITEMS counts what each character carries, if your game does. Pick the column it adds up (WEIGHT, or SLOTS) and its unit, write CAN CARRY as a formula like @might * 10, and name and place the bands yourself: LIGHT up to 50%, ENCUMBERED up to 100%, OVERLOADED past it to start, or none for the number alone. An install can say it still weighs while installed. Formula boxes now offer @carried, @capacity and what is worn added up by column (@armor_defense) under INSERT. Shown, never enforced: CARRYING on the sheet comes next.
- **FIRE and RELOAD on a gear line (8a4b).** A COUNT, such as a pistol's ammo or a wand's charges, shows how many are left, AMMO 4 / 6, with its button beside it (FIRE, or whatever your game calls it). FIRE uses one. RELOAD fills it from the ammo you carry, taking from that line's quantity, and asks which when you carry more than one kind. A rest your game names refills it too. It works on your own sheet, in the sheet tab and SHEET.EXE alike, and the GM can do it on a player's sheet.
- **Help writing a gear line's DAMAGE and DICE (8a3c2).** Under ✎, a line's DAMAGE or DICE says what it comes to on your character, such as ON THIS CHARACTER: 1d8 + Might mod (2): 3 to 10, worked out exactly as ROLL rolls it. A name your game doesn't have is flagged as you type it, rather than quietly counting as nothing when rolled. The eˣ button beside it writes a common shape (a number, a die, a die and a stat) or puts in one of your game's names.
- **The vitals box in the GM's view of a player's sheet (8s3d2).** When the GM opens a player's sheet (OPEN_SHEET), it has the same box as the player's own: DAMAGE, HEAL, TEMP, conditions, AC and rests, all on that player's token, and the player's own sheet follows.
- **The vitals box for every health model (8s3d1).** A game with two tracks (like Physical and Stun) gets a picker above the box: each track with its numbers, DAMAGE and HEAL hitting the one you picked, and the box saying when a full track spills into the other. A game counting wound boxes, harm, body locations or typed damage shows its own summary (WOUNDED, LESSER HARM and the like) where the box would be, changed in HEALTH ▾. Under the box, HEALTH no longer repeats the track buttons.
- **Conditions, armor and rests by the HP box (8s3c).** Under the vitals box, in SHEET.EXE and the ⧉ tab alike: your token's conditions as chips (+ CONDITION ▾ opens your game's list, × takes one off, hover one to see what it does), your token's armor class for quick reference, as your game names and counts it (AC, Shadowrun's ARMOR, a built system's own field; CWN's MELEE and RANGED AC both; none in a game without one, or Cyberpunk, whose SP is on the sheet), and REST ▾, which opens your rests right there on any tab. REST ▾ is now the one place to rest on your own sheet (the RESTS section on STATS moved into it), and it opens by itself when the GM calls a rest. A HEALTH section that only repeated your HP and max isn't drawn beside the box any more; MAX now says on hover what a feature added to it. The HEALTH panel under the box no longer repeats the conditions, CURRENT / MAX are centered on the box, the AC sits centered between + CONDITION and REST (on a line of its own where they don't fit), CWN's STIM button reads STIM (+1 STRAIN on hover) so it fits, and the box's buttons are all solid.
- **A vitals box on the character sheet (8s3b).** Under the HP bar, in SHEET.EXE and the ⧉ tab alike, on every tab: HEAL, an amount and DAMAGE stacked on the left (in CWN, STIM too), and CURRENT / MAX and TEMP in large numbers beside them; click TEMP to set it. Your token, the map and every open sheet change together, as with the HEALTH window. The HIT POINTS label under the numbers, or a click on the HP bar, opens the HEALTH panel right there with max HP, injuries and conditions, without repeating the box's buttons. With no token on the map it offers CREATE HEALTH RECORD. A game whose health isn't one pool of HP (wound boxes, tracks and the like) is changed in HEALTH ▾. The HEALTH window on the map is unchanged.
- **Roll DAMAGE and other dice from the GEAR tab (8a3b).** Every DAMAGE and DICE box on a sheet's gear tables has a ROLL button beside it. It rolls the line's own dice, or its item's, reading the character's stats (1d8 + Might mod), and the roll lands in the log and the dice tray like any other: "Wren rolled Longsword DAMAGE 1d8 + @might_mod [5 + 2 = 7]". It works on NPC sheets too. Putting the damage on a target comes with the damage rules later in Phase 8.
- **Uploading items (8aL3b).** Under the item list on the ITEMS tab: IMPORT, DOWNLOAD EXAMPLE and DOWNLOAD THIS LIST. The example is made from your system: a section for each of its types with that type's own columns, what an item needs in its own words, a cost column only if it has installs, and made-up rows that fit each column. Fill it in a spreadsheet, paste or upload it, and PREVIEW shows what would be added and changed, naming any line with a mistake before anything happens. APPLY puts the rest into the draft.
- **Item types on the sheet (8a3a).** A custom system with item types shows the GEAR tab as a table per type, each with its own columns: WEAPONS with DAMAGE and RANGE, ARMOR with DEFENSE. A line named like one of the system's items shows that item's values faintly until you type over them. Each table has its own + to add something by hand, like a stick that does 1d4, and it stays in that table. Lines keep their type and values when you buy or are given one more of something. Rolling DAMAGE from the sheet comes next.
- **Item types in the builder (8a2).** The ITEMS page has ITEM TYPES above the items. Every system starts with GEAR (WEIGHT and PRICE); add WEAPONS, ARMOR, CONSUMABLES or SPELLS from a preset, or a blank type, and give each its own columns: a number with a unit, words, DAMAGE, other DICE like healing, a COUNT with its button, the rest that refills it and the items it reloads from, or PICK ONE of a few words. Each item now has a TYPE and a box for each of its columns. Sheets show them from the next piece.
- **IMPROVE BY USE on the character sheet (7f3b).** In a game whose stats improve by use, each stat that improves has a small mark beside its name, filled once it is marked. A roll of it marks it, as the system says (a success, any roll, or by hand only), and the player, or the GM on their sheet, can click it to tick or clear it; its tip says what marks it and when it rolls. At the rest the system picks, each marked stat rolls to improve, the result goes in the log, and the marks clear.
- **IMPROVE BY USE on the builder's LEVELS page (7f3a2).** HOW THEY ADVANCE has an IMPROVE BY USE button, and turned on, a section to set it up: STATS THAT IMPROVE (a group, or every stat; groups of ranks aren't offered), MARKED BY (a successful roll of it, any roll of it, or by hand only), AT which rest, the ROLL, what it IMPROVES IF OVER, what it THEN ADDs, and UP TO. The roll, target and gain are formula boxes that take dice and @this, the stat being improved, each said in words under it ("1d20 · 1 to 20"). A line says what it all does ("At LONG REST, each marked stat rolls 1d20; over 10, it gains 1, up to 20. The marks clear."), and the section names anything that can't work yet. Every setting has its "?".
- **AWARD XP in a game that only spends it (7f2c2).** The GM panel's AWARD_EXPERIENCE now opens in a system that spends XP and has no levels. The window is named with the game's own word (KARMA.EXE), says the points are given to spend, and has no LEVEL_UP or LEVEL_DOWN buttons, as there are no levels to give. SET XP TO says what the characters bought stays. Where a system both spends XP and has levels, the window keeps its level buttons.
- **SPEND XP on the character sheet (7f2c1).** Where XP is spent, the sheet's CHARACTER tab has a SPEND XP section (named with the system's own word for XP): what is unspent, with what was awarded, spent and is waiting for the GM; a BUY beside each stat and option on the price list, at its price, or saying why it can't be bought (at its most, a requirement not met, waiting for the GM, not enough XP); and SPENT, every purchase newest first, with who made it. With PURCHASES WAIT FOR THE GM on, a player's purchase shows PENDING with its XP held. On a player's sheet the GM has APPROVE and DECLINE for a purchase waiting and UNDO for one made, which gives the XP back. SPEND XP is also a layout a section can take on the CHARACTER SHEET page.
- **SPEND XP on the builder's LEVELS page (7f2b).** HOW THEY ADVANCE has a SPEND XP button beside XP LEVELS and MILESTONE (named with the system's own word for XP). Turned on, a WHAT XP BUYS section lists what XP can buy, each as a card: RAISE A STAT, with which group it raises (or every stat), what one step costs and how high it can go; or AN OPTION, with the list it buys from (lists with levels aren't offered) and what it costs. A stat's cost box reads the stat as it is (@old) and as it will be (@new), with a NEW RATING TIMES shape and "5 for each new rating · sample New rating 3: costs 15" under it; an option's cost says what it costs too. PURCHASES WAIT FOR THE GM is a switch. The section names anything that can't be bought yet, and every setting has its "?".
- **Ranks when a character is made and goes up (7f1c2).** NEW CHARACTER asks a stat held as a rank by name, under RANKS on its stats step, and never gives it one of the step's numbers. A player can pick up to the stat's AT START and no further (the ranks past it are greyed, and the server refuses them too); the GM may give any. A level-up INCREASE on a ranked stat raises it a rank a point, up to its top rank, and LEVEL_UP.EXE shows the rank it goes to by name.
- A rank on the sheet (7f1c1). A stat held as a rank is a picker of its ranks by name, with its worth beside it (= 7), starting at the lowest; formulas read the worth. An NPC's own sheet has the pickers too, and a sheet uploaded through IMPORT can give a rank by its name or its step. The SKILLS in Testfall are PROFICIENCY ranks. Keeping to AT START when making a character, and a level-up raising a rank, come next.
- RANKS in the builder (7f1b). STATS & RULES has a RANKS tab: lists of named ranks, lowest first, from a preset (PROFICIENCY, DOTS, THE LADDER, SKILL RANKS) or empty, each rank with its name and worth (a number or a formula like 2 + @level), moved, added and removed. Once a system has one, a stat's HOLDS picks A NUMBER or a list; a ranked stat sets AT START, UP TO (the highest a new character may pick) and its sample as a rank, and FORMULAS read its worth. The sheet's rank picker comes next.
- INSTALL on the GEAR tab (7e4c). A gear line named like an item that needs an install (CYBERWARE, say) shows what it costs, and INSTALL: the player's or the GM's. Installed, it works, its cost counts on its stat (named by it on the badge), and its line is locked until REMOVE, which gives the cost back. Each install has a counter over the gear, CYBERWARE · STRAIN 2.75 OF 3, amber at its limit; past it a player's INSTALL can't be pressed and says why, and the GM's says INSTALL ANYWAY. A shop never offers to buy an installed item.
- INSTALLS on the builder's ITEMS page (7e4b). Beside SLOTS, a system can have installs, like CYBERWARE: each with what it costs against (any stat or formula but the token's maximum), whether each one ADDS TO it or TAKES FROM it, and how far it may go, NEVER PAST or NEVER BELOW a number or formula like @might. An item's features can need INSTALLED AS one, with a COST (fractions allowed). The GEAR tab's INSTALL and REMOVE come next.
- A system's items in its shops (7e3c). CATALOGUES.EXE has DOWNLOAD ITEMS: a catalogue of the system's items on the gear's shelf, with their words and each price left for you to fill in (a row without a price is left out, so nothing is sold free by mistake). Its preview names the lines that are items, bought each is that item to WEAR and ATTUNE, and any line only nearly named as one, such as Ring of Migt, with the item it nearly is. The ITEMS page says where to sell and give them.
- WEAR and ATTUNE on the GEAR tab (7e3b). A gear line named like one of the system's items shows it under the line: what slot it needs, WEAR (WORN · TAKE OFF once on), ATTUNE once worn (ATTUNED · END once attuned), and what it is doing, WORKING or why not. Each slot is counted over the gear, ATTUNED 2 OF 3, amber when full; with none free a player can't attune, and the GM's button says ATTUNE ANYWAY. On a player's sheet the GM can type that character's own count. An item's features with uses tick on its line. A system with items and no lists now shows their bonuses on the stats too. The GM's GIVE.EXE lists the system's items under ITEMS, each with what it needs and its words, and gives one as a stowed gear line of its name, ready to wear.
- An ITEMS page in the builder (7e2b), after CHOICES. SLOTS are things each character has so many of, like D&D's ATTUNED, three each; make none and the word never shows. Each item has a name, words, what its features need (CARRIED, WORN, or WORN and in a slot), and features made as a class's are on CHOICES (bonuses, uses a rest refills, rolls, changes to a roll), never at a level, opening a list or giving an increase. A shop sells an item by its name. Wearing and attuning at the table come next.
- The ways a bonus counts, in the builder and on the sheet (7e1b). Each modifier on CHOICES now has ADD or AT LEAST. AT LEAST sets a value that high unless it is already higher, like an Amulet of Health's CON 19, and its words line says "at least 19". An ADD can say where it STOPS AT: +2 CON, never past 20. The token's maximum is only ever added to. On the sheet, the stat's badge names what each bonus really gave: `Ring (+2, stops at 20) +0`, `Amulet → 19`, or `(already higher)`.
- An uploaded sheet's HP MAX, where health is per level (7d7c). The importer, the blank PDF form and the JSON template now ask for it, under the game's own word for it. A whole upload keeps it as the maximum for the levels the character has, and each level gained in CITY_NET adds to it as usual. What each level kept before the upload is cleared, as the upload is the whole character. The record on the CHARACTER tab shows it as one line (L1–3 · HEALTH 31), and the GM can CLEAR it to count each level as the game does. Left empty, each level counts as before.
- What each level gained, on the CHARACTER tab (7d7b2). Under the class picks, folded shut, a record both the player and the GM read: each level's health and how it came (the full die, a roll, the average, set by the GM), with what each level adds, and the maximum it all comes to. Each ability increase shows what it went on, or the feat taken in its place. The GM, on a player's sheet, can clear a past level's roll, set any level's die result, put a set level back, and clear an increase. The player rolls a cleared level again right there (to the dice tray) and spends a cleared increase with − and +, as in LEVEL_UP.EXE.
- **FILL IT IN FOR THEM, for a level up.** On a player's sheet, the GM's line now always shows their level, and whether one is ready, with FILL IT IN FOR THEM. It opens the player's LEVEL_UP.EXE with every limit off: no XP needed, FINISH with nothing rolled (health takes its average), nothing picked or no points spent, and what they don't meet added anyway. The window says what FINISH will leave. Everything is done on the player's sheet, in their name.
- **A feat taken instead, in LEVEL_UP.EXE and on the sheet.** Where an increase offers a list, ABILITY INCREASE has OR A FEAT INSTEAD: that list's options, one picked in place of the points, and USE THE POINTS INSTEAD to go back. FINISH goes with either. On the sheet, the feat is kept under the feature that offered it, and while the points aren't spent the sheet offers it there too. The feature says RAISES STATS: 2 POINTS, OR A FEAT.
- **OR A FEAT INSTEAD.** An increase on CHOICES can offer a list instead of its points, as D&D offers a feat in place of an Ability Score Improvement. The list must be picked THROUGH FEATURES or BOTH, and the page says so when it isn't. Going up, the player then takes the points or one pick from that list, never both. A pick taken there means the points don't count, and once the points are spent the list has no room there. Taking it in LEVEL_UP.EXE comes in the next piece.
- **ABILITY INCREASE in LEVEL_UP.EXE.** A level that unlocks an increase gets its own folder: each stat it may raise, its value now, and − and + to spread the points, within the most on one and where the stats stop. FINISH waits until every point is spent, and leaving keeps what was spread. The stat's badge then says where the points came from (14 → 16, Ability Score Improvement +2), what was typed stays as it was, and the GM's LEVEL_DOWN takes them off again. A feature on the sheet says it RAISES STATS.
- **Ability increases on CHOICES.** A feature can now RAISE STATS: the points it gives, the most on any one stat, which stats (all of them, or one group such as ABILITIES) and where they stop (D&D's 20, or no limit). D&D's 2 points, Pathfinder 2e's +1 to four and 13th Age's +1 to three all fit. The page says the setting in words. Players spend it when they go up a level, which comes in the next piece.
- **ROLL TO BEAT.** A fifth way to gain health per level: going up, roll against your current maximum. Beat it and the level gains more; otherwise it gains nothing. The GM picks what is rolled: A POOL (6d10 and a d6 gained to start, as Mörk Borg does, both changeable) or A DIE PER LEVEL (every level's die and the new one, with what each level adds; beaten, the new level's die again). Each way shows an example on the LEVELS page. The roll goes to the dice tray and is kept until the GM clears it.
- **REROLL ALL, KEEP HIGHER.** A fourth way to gain health per level, as Cities Without Number does it. Going up, ROLL THEM ALL rolls every level's die again (each class level with its own), plus what each level adds for every level. If the total beats the current maximum, it becomes the new maximum; otherwise the maximum goes up by 1. It's kept like any health roll until the GM clears it, and that level's gain isn't recounted when a stat changes.
- **Rolling for health per level.** GAINED BY on the LEVELS page can now be ROLL or THE PLAYER CHOOSES. LEVEL_UP.EXE's HEALTH folder throws the class's die in the tray, and NEXT and FINISH wait until health is settled. The roll is kept the moment it's made: the player can't roll again or switch class until the GM clears it. THE PLAYER CHOOSES offers TAKE (the average) or ROLL. The GM sees LEVELING UP on the player's sheet, with the roll and CLEAR THE ROLL. LEVEL_UP.EXE now stays in front of the tray when it opens, as NEW_CHARACTER.EXE does.
- **Max health per level.** MAX HEALTH on the LEVELS page can now be PER LEVEL. Level 1 has the full die. Each level after it gains half the die, rounded up, plus what EACH LEVEL ADDS (a formula, like `@con_mod`). The die is each class's HIT DIE from CHOICES, or one die for every level. LEVEL_UP.EXE has a HEALTH folder saying what the level adds, and each level's gain is kept on the sheet. A stat changing recounts every level, and the token follows. LEVEL_DOWN takes that level's gain back off. Rolling for it comes next.
- **Max health from a formula.** On the LEVELS page, MAX HEALTH can be A FORMULA instead of the number on the token, typed in the same formula box as STATS & RULES, so it can read stats, other formulas and levels (`10 + @con * @level`). At the table, the token's max health follows it as the sheet changes, and the token's current health moves along with it. Features that add to max health still add on top.
- **Picks and new classes in LEVEL_UP.EXE.** When a new level opens a pick (a path, a feat, a school), the player makes it right in the window, and FINISH waits until they have. The window also offers classes they don't have yet, at level 1, greyed out with what they need when they don't meet it. Everything is checked as a pick on the sheet would be, and if one pick can't be made, nothing changes and the window says why.
- **LEVEL_UP.EXE.** LEVEL UP READY on a sheet now opens a window, as making a character does. With more than one class, the player picks which goes up first. Then they see what the new level unlocks: the class's features, those of anything picked under it, and what everyone gets at that level. Nothing changes until FINISH. LEAVE FOR NOW keeps their place, and the sheet says LEVELING UP · CONTINUE. Picks a new level opens are still made on the sheet for now.
- **XP on the blank form.** Where characters earn XP, the downloadable PDF form and the JSON template have a line for it under your game's own word, and an uploaded sheet brings that amount with it. Left empty, the character keeps what they have. Typing on the sheet still can't change XP: only the GM, or an uploaded sheet.
- **Going up a level on a system you build.** Once a player's XP reaches the next level, or the GM gives them a level, LEVEL UP READY blinks on their sheet, and on the rail when it's closed, and they go up themselves, picking which class if they have several. Whether they may is your table's call, not the app's. The GM's LEVEL_UP and LEVEL_DOWN sit in the same window as the XP, and a milestone game gets that window with no XP in it. Where levels go up this way, a player no longer has + and - on a class and can't type a stat called level: the GM still can, and an uploaded sheet still sets it.
- **XP on a system you build.** The GM gives XP from the window beside PAY_PLAYERS, to one player or several, EACH or SPLIT, under the game's own word, and SET XP TO puts a mistake right. Players see a meter under their HP bar, in cells like it, saying how much is left and what carries over into the next level. Only the GM gives XP: there's nothing for a player to type. Going up a level comes next.
- **The builder's LEVELS page.** A new page on the rail says how a game's characters advance: XP LEVELS, MILESTONE, both or neither, the same answer as SETUP's. It sets the highest level and the XP table, filled from what level 2 costs and a multiplier for each range of levels, like levels 1 to 5 x 2 and levels 6 to 10 x 1.5. Any level can be typed over. XP past a level carries into the next, as the table holds running totals. Players don't see any of this yet: the meter on the sheet comes next. The XP word is renamed on WORDS, as it already could be.
- **Picks on the form.** The blank PDF and the JSON template now have a line for each list a character picks from: a dropdown with a level box where one is picked, or names with commas between where more can be, like `Soldier 3, Mage 1`. A list under a feature is on the form too, placed under whatever opens it. An upload is the character, complete: IMPORT reads the lines by name, one the character doesn't meet comes in as it is, said in the preview first, and it replaces whatever a list held, locked by a roll or not. A list it doesn't name is cleared, said in the preview first. Only what it can't place is left out, said by its line: a name it can't find, no room, or nothing opening it. The inventory is the exception: an upload adds to it, stacking what matches, to be tidied on the sheet. An upload doesn't hand out what an option gives.
- **FILL IT IN FOR THEM.** From the line on a player's sheet, the GM opens the same new character flow on that player's sheet with every limit off: every folder open, NEXT and FINISH never held, stats typed in whatever way the game sets them, and a kit or option not met can be added anyway. Money left unrolled is rolled at FINISH and logged.
- **CLEAR THE ROLL.** A kept roll stays kept, and the GM can now take one off while filling in: stats, starting money or an option's money. The roll button comes back for whoever is at it, so a player can throw their own dice again, and the old roll stays in the log. Clearing stats also takes their numbers off. Players are now told "Your GM can clear it for another go."
- **The GM's side of a new character.** On a player's sheet the GM now sees where they are in the guided flow, like `CREATING · STEP 3 OF 6 · THE STATS`. **SKIP IT** marks them done as they stand. **START OVER** asks first, then clears their name, stats, picks and rolls and asks them again, with the buttons blinking. On a finished character it also takes back the kit items and money FINISH gave, as far as it can: an item they no longer have is passed over, and money stops at 0. Characters finished before this was recorded keep what they were given, and the warning says so.
- **START FRESH, for a system you deleted.** Installing the file of a system deleted here used to offer only BRING IT BACK, with every character, bank and token played in it. START FRESH now sits beside it and installs a new, empty copy. It asks first, as the old characters stay hidden and that file won't bring them back again. The new copy still counts as that file's system, so a later version offers UPDATE. It works from a `.citysys` or a `.zip`.
- **What a CHOICES option gives now reaches the table (7c4e2).** A new character gets the items and money of every option they hold as they finish NEW_CHARACTER.EXE, nested picks included, with the KITS and MONEY steps on or off, and on top of what those give. Each option says what it gives beside it before it is picked. Money set to a roll is rolled on that option's own step, once, holding NEXT until it is, written to the dice log and thrown in the tray, and it stays with that option if the player swaps away and back. An option that never had a step to roll on, as in a list everyone has, is rolled at FINISH. A plain sheet, an upload or a game with the guided flow off gives nothing, and with the BANK part off no money is said or paid. A sheet designed without an inventory is now refused for options giving items, as it is for kits.
- **What a choice gives, in the builder (System Builder, Phase 7c):** a CHOICES option, like a backstory or a class, can now say what a new character holding it starts with: items typed like Crowbar, 3x Rations, and money per currency as a number or a roll. They travel in the system file, and the CHOICES IMPORT and its downloads read and write them, in gives and money columns. Players don't get them yet: that comes next.
- **Starting money (System Builder, Phase 7c):** the NEW CHARACTER page's MONEY step says what each currency starts at: nothing, a number, a roll like 3d6 * 10 in whole pieces of it, or typed in by the player. A roll is made once on the secure dice, thrown in the tray and written to the log. It is all paid into the bank as they finish, once. With the BANK part off, or nothing set, the step isn't asked. An uploaded sheet is paid nothing, as it is taken as it is.
- **Kits in the GIVE window (System Builder, Phase 7c):** GIVE.EXE now lists a system's kits beside its items, under KITS, each saying what is in it. The GM can hand any kit to anyone with a sheet at any time, whoever it was meant for, including one marked THE GM GIVES IT, or one whose requirement isn't met. The items land in the inventory, and the player is told what was in it.
- **Starting kits at the table (System Builder, Phase 7c):** the new character window now has a KITS step. It says what everyone gets, and offers the kits to pick from, one at a time, each saying what is in it. A kit going ONLY IF is off until its requirement is met, saying what it needs. Nothing lands until they finish, when each item becomes its own line in the inventory, stacking with the same thing already carried. A kit the GM gives is never shown to players. An uploaded sheet gets no kits, as it is taken as it is.
- **Kits in the builder (System Builder, Phase 7c):** the NEW CHARACTER page's KITS step now makes named kits of items, typed like Rope, Lantern, 3x Rations, each saying who gets it: EVERYONE GETS IT, A PLAYER MAY PICK IT, ONLY IF a requirement is met, or THE GM GIVES IT. They travel in the system file. Players aren't asked for them yet: that comes next.
- **Point buy for a new character's stats (System Builder, Phase 7c):** stats can now be set by POINT BUY on the NEW CHARACTER page, with the points to spend, the lowest and highest number, and what each number costs. 1 FOR 1 and CLIMBING fill in the costs, and any box can be changed. Every stat starts at the lowest, the player buys up and down with the points left always in view, and any left over are simply unspent. The server holds them to the points. The builder says if a range doesn't fit a stat, a cost is missing, or the points don't cover every stat at its lowest, and the system can't be published that way.
- **Rolling a new character's stats (System Builder, Phase 7c):** stats can now be set by ROLL on the NEW CHARACTER page, with a formula like 4d6 drop lowest. The server rolls one number per stat on the secure dice, the table sees it in the tray and the dice log, and what comes up is kept. IN ORDER puts each number straight on the next stat; ARRANGE lets the player place them as they like. The builder says if a formula doesn't read, or could come to a number a stat can't hold, and the system can't be published that way. A roll made in NEW_CHARACTER.EXE, here or on a list, opens the tray beside the window rather than over it.
- **A fixed array for a new character's stats (System Builder, Phase 7c):** on the NEW CHARACTER page, stats can now be set from A FIXED ARRAY: the same numbers for everyone, each placed on the stat they choose. Players pick a number, then a stat, and can swap or take a number back until they finish. Each step can have its own way, so ABILITIES can use an array while SKILLS are typed in. The builder says if there are too few numbers or one doesn't fit a stat, and the system can't be published that way. While a character is being made, a stat set this way can't be typed over on the sheet. Once they finish, the sheet works as it always has.
- **Which stats a new character is asked for (System Builder, Phase 7c):** the NEW CHARACTER page now says how the stats are asked. ONE WAY FOR ALL is one step for every stat, with any group left out for numbers nobody sets at creation, like stress. GROUP BY GROUP gives each stats group its own step, which can be moved and switched off on its own. Changing between them keeps the stats in the same place and what was left out still left out. Players are asked what is set here, and a stat left out stays on their sheet. The other ways to set stats come next: until then they are typed in.
- **NEW_CHARACTER.EXE (System Builder, Phase 7c):** with GUIDED NEW CHARACTER on, a player with a blank sheet sees CHARACTER_CONTROLS blink, then CHARACTER_SHEET, which opens a window walking them through the steps their GM set, in order: who they are, their stats typed in, then each list to pick from. What they choose is written to their sheet as they go, and LEAVE FOR NOW loses nothing: the sheet shows CREATING · CONTINUE, which opens it on the same step. Finished, it closes on their sheet, which works as it always has. It also offers UPLOAD A SHEET, today's IMPORT, taken as it is with no steps after it, and THE BLANK FORM. While making a character a player may take a pick back, except on a list rolled only. Anyone with a sheet already is never asked. Kits, starting money and the other ways to set stats come next.
- A new builder page, NEW CHARACTER: a GM can turn on GUIDED NEW CHARACTER and set the steps a player is walked through, in their order, each on or off: who they are, the stats, one for each list on CHOICES, kits and money. A list made later joins by itself, and a list placed before a stat it needs says so. Nothing changes at the table yet: the window players get comes next.
- Formulas can ask what a character has: has(second_wind) is 1 while they hold that option or have that feature unlocked, else 0. It works in formulas, requirements ("MAGE needs SECOND WIND", said by name on the sheet), a feature's amount, a roll's ADD and a rest's amount. The formula box's INSERT lists every option and feature under CHOICES, and catches a misspelt name; so does PROBLEMS. On the map, it reads in names as a row on the formula.
- On the builder's map (GRAPH), a list with levels is now a LEVELS node, with a row and a dot for its total and each option's level, so a formula reading @soldier_level is wired like any other, and you can draw one in. A feature's bonus is a dashed wire from its list into what it changes. Both are read from CHOICES and changed there: the node's GO TO opens the list, and clicking a bonus wire offers GO TO CHOICES in place of CUT. A list with no levels and no bonuses stays off the map.
- ROLL FOR IT on the sheet: a list with a table to roll on has a ROLL FOR IT button beside its options. The server rolls it, the dice tray throws it and the log says what came up ("Wren rolled Background (d6) [4 = 4] — SCRIBE"); the sheet marks that option TAKE IT. BY HAND OR ROLL: any option can still be picked, and players may roll again. BY ROLL ONLY: players can't pick by hand, roll once, and take what came up; the GM can pick any option for them and ROLL AGAIN. Works under a feature that opens a list too.
- A list on the builder's CHOICES page can have a table to roll on, like a book's "roll your background": pick its dice (d6, 2d6, d20, d100 or the system's own) and the rolls are shared out evenly over its options, each one changeable. A roll on two options, or rolls on none, are named beside the table. PLAYERS PICK sets how players choose from it: BY HAND, BY HAND OR ROLL, or BY ROLL ONLY. The CHOICES import and its downloads carry each option's roll. Rolling for it at the table comes next.
- Where a game's rests are finished on each sheet, the GAME tab's RESTS shows who has finished the rest the GM called: WAITING ON 1 OF 3, a line for each player (finished, or finished by the GM, with what it changed and the dice spent; resting; not finished yet), and the NPCs it rested at once. FINISH FOR one player, or FOR EVERYONE still resting, finishes it as they would have, asked first. The list follows the players as they finish (R4).
- **Resting on the sheet (R3b).** A system whose rests are finished on each sheet gives every
  character sheet a RESTS section, after CHOICES: a button for each of the game's rests. Each asks
  first, so a stray click rests nobody. A rest the recovery dice are spent at opens its panel, with
  the dice to spend and FINISH, which asks too; a rest with nothing to spend applies once asked.
  FINISH does everything a called rest does: refills, uses, dice back, health and a line in the log.
  The GM can rest anyone from their sheet. In the GAME tab, CALL now asks first; in such a system it
  opens the rest on each player's sheet, CALLED BY THE GM, for them to finish, and NPCs rest at once.
  The recovery dice move from CHOICES into the rest panel; dice spent any time, or in a system whose
  rests are at the GM's call, stay in view in the RESTS section. CUSTOMIZE keeps RESTS as a section
  to move like any other.
  On the builder's RESTS page, the panel below the rests is headed FOR EVERY REST, as its recovery
  dice and RESTS ARE FINISHED are the same whichever rest is picked; and each rest's own panel says
  what it does with the dice ("Hit Dice: spent at this rest · gives back nothing"), with SETTINGS
  taking you to them.
- **WHAT PLAYERS GET on RESTS (R3a).** Under the recovery dice, a box says in the system's own words
  what the settings give a player on their sheet, and what they give the GM: REST buttons or none,
  when and where the recovery dice are spent, and who opens spending. It changes as the settings
  change. Under it, the server side of resting from the sheet: a player takes one of the game's
  rests on their own character, doing everything a called rest does (refills, uses, recovery dice
  back, health, a line in the log), in a system whose rests are finished on each sheet; the GM may
  for anyone. The sheet's REST section comes next.
- **A slow map says why.** A browser with hardware acceleration turned off draws the 3D map slowly,
  with no word of why. Now the GM and players see a small notice when the browser itself says it
  draws in software: HARDWARE ACCELERATION IS OFF: THE 3D MAP WILL BE SLOW, with the steps to turn
  it on in their browser (Firefox, Chrome or Edge). It never shows from a guess. DISMISS stops it
  for good in that browser. SYSTEM_INFO has MAP SLOW?, the same steps to open any time (some
  browsers, Firefox among them, draw slowly without saying so), and a WARN ME IF HARDWARE
  ACCELERATION IS OFF switch, kept in the browser, that turns the warning back on.
- **Recovery dice on the sheet (R2b).** A character's recovery dice now head their sheet's CHOICES
  block: the system's name for them, what one heals and where they're spent, and each pool (a d10
  for each Fighter level, say) as pips lit while left. SPEND rolls as many as − and + say: the dice
  tray opens, the heal goes onto the character's tokens, and everyone sees the line in the log. For
  real dice, click a pip to tick one off, or back. A rest that gives them back lights them again.
  In a system that leaves spending to the GM, the GAME tab's RESTS has OPEN SPENDING: while it is
  off, players' dice wait ("THE GM OPENS SPENDING"); the GM can spend them on any sheet any time.
- **Recovery dice can be left to the GM (R2a).** RESTS' RECOVERY DICE has SPENDING: ANY TIME, where
  players spend them from their sheet whenever they like, or WHEN THE GM OPENS IT, for a GM who wants
  control, where players spend or tick them off only while the GM has spending open. Under it, the
  server side of recovery dice at the table: each character's pools from their classes (one per
  class with a die, as many as its level, or one pool of a formula's count), spending them with a
  roll that heals through the system's health model onto every token of theirs with a dice-log line
  for everyone, ticking them off for real dice, and rests giving them back. The pools on the sheet
  and the GM's switch come next.
- **Recovery dice and HIT DIE in the builder (R1b).** A class (any option of a levelled list) now
  has a HIT DIE on CHOICES: NONE, D4 to D20, or OTHER for any size from 2 to 100 sides. RESTS has
  RECOVERY DICE under the rests, off until turned on: a pool each character spends to heal at a
  rest, like D&D's hit dice or 13th Age's recoveries, with no presets. Name it, then choose how many
  each has (one per level, or a formula like 8), what one heals (its die, or its die for each level,
  plus a formula like `@con_mod`), the rests it is spent at (or any time), and what each rest gives
  back (nothing, all, half with at least 1, or an amount). RESTS ARE FINISHED says whether a rest the
  GM calls applies at once or opens on each player's sheet. Turning LEVELLED off takes a list's dice
  with it, and deleting a rest takes it out of the recovery dice. The pools on the sheet and the REST
  panel come next; until then these are saved with the system and rests apply at the GM's call.
- **STATS & RULES' formulas say what they read, and catch a misspelt name.** A name the system
  hasn't got (`@strr` for `@str`) used to count as 0 without a word, on STATS & RULES and in the
  graph view's panel, and PUBLISH let it through. Now each formula has a line under it saying it in
  words ("worked out from Strength", "2 for each level", "your Strength"), and a misspelt name shows
  there in red with a USE @str button that fixes it. In a condition, the IF, THEN or ELSE with the
  mistake gets the line. The page's own INSERT panel and VALUE column stay as they were, and all its
  formulas are read in one request a moment after typing stops.
- **The formula box on ROLLS and RESTS.** A roll's ADD and AGAINST, and a rest's refill amounts,
  now get the same box as CHOICES. A line under each says it in words with what it comes to for
  the sample character: "against your rolled stat · sample, rolling Strength, rolled stat 16:
  target 16", "1d8 + CON modifier · sample CON modifier 2: 3 to 10". A roll's box rolls the first
  stat in ROLLED BY. Dice in a rest are said as the least and most they can come to. A misspelt
  name shows in red with a fix (`@thsi` offers USE @this). A typo in ADD or AGAINST used to count
  as 0 at the table without a word. The formula button writes common ones for you: THE STAT
  ROLLED and ITS MODIFIER on a roll, DICE and DICE AND A STAT on a rest (pick how many, which die
  and which stat or formula). INSERT lists what each box can read, the stat being rolled first on
  a roll.
- **Subclasses follow their class's level.** A list a feature opens, like Fighter's Martial
  Archetype opening the archetypes at 3, now takes the level of the pick that opened it. Champion's
  features get AT LEVEL on CHOICES, grouped by level, and unlock by the Fighter's level: Improved
  Critical at 3, Remarkable Athlete at 7. Before, every feature of an archetype unlocked the moment
  it was picked. This goes down the lists (a Battle Master's maneuvers follow the Fighter too), and a
  list opened by a feat with no levels still has everything at once. The archetype never adds to the
  character's level. The list's page says whose level it follows, and the sheet's NEXT line counts
  toward it. A pick offer for a word starting with a vowel now reads "Pick an Archetype".
  IMPORT reads and writes these levels too: the level column is now offered and read for any list
  whose features unlock at a level, an archetype list or one everyone has, where before it was read
  only for a LEVELLED list and dropped for the rest. A system file carries them as well.
- **Formulas on CHOICES say what they do, and help you write them.** Under a modifier's amount, a
  feature's USES and an option's REQUIRES, a line now says the formula in words with what it comes
  to for the sample character: "+2 for each level · sample Level 3: +6", "needs Strength 13 or
  more · the sample (Strength 16) meets it". A mistake shows in red before you publish, including a
  name the system hasn't got: `@lvl` offers USE @level to fix it. The new formula button beside each
  box opens SHAPE, which writes common ones for you (A NUMBER, PER LEVEL, PER CLASS LEVEL, HALF
  LEVEL; AT LEAST and LEVEL AT LEAST on a requirement), and INSERT, the names the box can read, put
  where your cursor is. The × that removes a modifier is now red.
- **Features that add to the token's maximum (7a5a3).** A feature whose modifier is on HP MAX (or
  WOUNDS, under a wound count) now moves the token's real maximum, not just the number the sheet
  names: a level 3 fighter picking Tough (`2 * @level`) goes from 20 to 26 of 26, the current
  moving with the maximum. A level up or down, or a change to a stat the bonus reads, moves it
  again, and when the pick stops counting (dropped, or locked) it comes back off. Damage, healing,
  rests and the health window all read the real number. The sheet names the bonus on its HP box
  (20 → 26, Tough +6), and CHARACTER_CONTROLS' MAX HEALTH now follows the token when its maximum
  changes elsewhere, so SAVE_STATS can't write an old number back. A new version of the running
  game moves every player's token at once.
- **Lists inside lists, and lists every character has (7a5a2).** On the CHOICES page each list now
  says how it is PICKED: ON ITS OWN, as before; THROUGH FEATURES, only under the features that open
  it (a SOLDIER's SPECIALTY at level 3); BOTH, some at the start and more from features, like feats;
  or EVERYONE HAS IT, nothing to pick, every character has its options (a requirement still deciding
  who), their features unlocking by the character's level, for what no class gives. A list shows
  which features open it (OPENED BY), and a feature opening a list says HOW MANY picks it gives. On the
  sheet, the pick waits right under its feature, PICK A SPECIALTY, and the chosen one hangs there
  with its own features. Lower the level and it is kept, greyed, until the feature unlocks again;
  one left with nothing to wait under is listed at the foot for the GM. HELP on CHOICES says how.
- **A CHOICES list from a file (choices import).** A list with twelve classes and a hundred features
  no longer has to be typed in by hand. IMPORT on a list opens a panel where you paste or upload a
  table of its options (`name, description, requires`) and their features (`option, feature, level,
  words, uses, refill`), from a spreadsheet or typed. PREVIEW shows what it would add and change,
  each change old to new, before anything happens; APPLY puts it into the draft, live on PUBLISH like
  any other change. Names are matched, nothing is deleted, and modifiers, rolls and the rest of what
  a feature does are never touched. A line with a mistake is skipped, and you are told: a warning at
  the top names each line (click one to jump to it), the line numbers beside the text mark them with
  the mistake on hover, and APPLY says how many it will skip. DOWNLOAD EXAMPLE gives a file in the
  right shape made for your system (its stat names, its rests, a level column only for a levelled
  list); DOWNLOAD THIS LIST gives the list as it is, to keep a copy or to edit and import back
  without changing anything else.
- **The GM's tools in the CHOICES block, and bonuses named on the sheet (7a3b2).** On a player's
  sheet opened from their token, or on their own, the GM can take a pick away (DROP, asked first:
  the pick and what it gives go together) and add an option the character doesn't meet (it says
  NEEDS INTELLECT >= 13 · ADD ANYWAY, and stays clickable for the GM only). The GM can also set a
  player's class levels and tick their uses. And what picks do now shows on the fields themselves:
  a stat or formula a feature changes gets a small badge with its value, and its tooltip says how it
  got there ("10 → 11 (Guard Stance +1)"), the same badge CWN's cyberware uses.
- **Picking on the character sheet (7a3b1).** A custom system with lists now has a CHOICES block on
  its sheets (on STATS, after IDENTITY, on the automatic sheet; a block you can place on a designed
  one). Players see each list, their picks with their levels, the features each has unlocked and
  what they do, and the next one to come. They pick while a list has room (an option they don't meet
  is greyed, saying what it needs: NEEDS INTELLECT >= 13), raise or lower a class's level, and tick a
  feature's uses off and back, the rest that refills them named beside them. Hover a list's LEVEL
  for how it adds up: SOLDIER 3 + MAGE 1. When the server says no, the reason shows under the block.
  The GM's own tools on a player's sheet (taking a pick away, picking past a requirement) come next.
- **Features on the CHOICES page (7a2b2).** Each option now has its features, what a pick gives a
  character, grouped by the level each unlocks at in a levelled list and tagged with what they do.
  Open one to set its name, level and words, and any of: modifiers on a stat, formula or health
  field (+1 DEFENSE, +@mage_level), uses the player ticks off and a rest refills, rolls it gives,
  a change it lets a roll take (ADVANTAGE on a save), and another list to pick from when it
  unlocks. One feature can do several of these at once. Deleting one asks first, and every
  setting has a "?". The server already works out what these do to a character's numbers;
  picking on the sheet comes next.
- **The CHOICES page in the System Builder (7a2b1).** A new page on the rail, after STATS & RULES,
  for the lists characters pick from: classes, backgrounds, feats, playbooks, named in your game's
  own words (CLASS / CLASSES). Each list says how many a character picks (one, several or any),
  whether picks are LEVELLED, and whether MORE THAN ONCE is allowed, for multiclassing; a line
  under it says what that means, and which name formulas read its levels by. Its options each have
  a name, words for the table, and can have a requirement, a formula like @int >= 13. Deleting a
  list or an option asks first. HELP has a CHOICES topic and every setting a "?". Features, what
  each pick gives, are made on this page next.
- **Players needn't see what a roll is against: the builder's choices (6c4h).** At the top of STATS
  & RULES' ROLLS tab, PLAYERS SEE A ROLL'S TARGET: SHOWN, VERDICT ONLY or GM ONLY, with a live example
  under it of what a player sees and what you see. A roll can pick its own in its step 3 (PLAYERS
  SEE, there once the roll has a target), or follow the system's. HOW PLAYERS SEE IT opens a new
  HELP topic, WHO SEES THE TARGET: one roll on a player's tray and yours side by side, the three
  settings and ROLL AGAIN to try, and a table of what each keeps from players.
- **Players needn't see what a roll is against (6c4h, the server's half).** A system says how much
  of a roll's target players see, and a roll can say otherwise: SHOWN ("vs 15: SUCCESS"), VERDICT
  ONLY ("SUCCESS") or GM ONLY (only the total, and none of the effects that come only on a success or
  a failure). The GM sees all of it, marked HIDDEN FROM PLAYERS when something was kept back, live
  and in the history replayed after a reload; granted editors see what players see. A new system
  starts on GM ONLY; a system made before this keeps showing players everything until its GM picks
  otherwise. And PUBLISH now says when a version changes the rolls,
  their symbols and dice, or who sees a target: before, those changes went unmentioned.
- **DICE_TRAY.EXE tells you when someone else rolls (6c4g).** With the tray shut, another player's
  or the GM's roll makes the DICE_ROLLER button on the rail flash, and the DICE_TRAY.exe button in
  its menu too, until the tray is opened. Clicking the flashing rail button opens the menu and the
  tray together, and the tray opens on the roll history so you can see who rolled what. Your own
  rolls open the tray as before. The tray has a bell like chat's, right of ANIMATION, to turn this
  off; it is kept on your account apart from chat's bell, and starts on.
- **Pictures on DICE_TRAY.EXE's board while it waits (6c4f).** Between rolls the board shows a
  picture for as long as the table is quiet, and the next one after each roll: READY_ when it opens,
  then a game of PONG two paddles really play (they chase the ball, miss now and then, and the score
  shows either side of the net), a SNAKE that steers itself to its food, RAIN, PIPES laid a dot at a
  time, and a SCANNER sweeping side to side. Then BREAKOUT, a bat that follows the ball breaking
  three rows of bricks; BLOCKS, one falling game across the whole board with shapes of our own (a
  token's diamond, a cup, a bolt, a tower, a corner, a bar) coming in at random along the top, where
  each letter's square clears on its own: five dots filled in a row of it flash and go, and what is
  above them comes down; a STARFIELD flown through; and TUMBLING DICE rolling in to rest on a face.
- **DICE_TRAY.EXE's board is a 16 by 2 character display (6c4e).** The old 25 by 5 dot board could
  only show a number. The new one, two lines of sixteen letters in the theme's color, says what was
  rolled and what it came to: ATHLETICS 17, PHYSICAL SAVE 14 / SUCCESS, an attack's TO HIT 15 HIT /
  DAMAGE 7 together, the symbols left on a system's own dice (3XGOOD 2 HIT / 2 EDGE), a word die's
  faces. A plain roll still shows its total in big digits across both lines. Its letters flicker
  while the dice roll and decode into place as they land; more than two lines turn pages; after ten
  seconds it goes back to READY_.
- **Share a system with its uploaded images.** A system with pictures uploaded for it (a symbol's,
  a condition's or a currency's icon) used to share only their addresses, so on another server they
  showed as broken images. EXPORT in MY SYSTEMS now asks first: ticked, it saves a .zip of the
  system and its images, each named for what it is, with a list of where each is used; unticked,
  a .citysys without them, where each falls back cleanly (a symbol shows its mark or first letter,
  a condition a drawn icon, a currency none). INSTALL A FILE takes the zip too. A zip is read with
  care: nothing in it is unpacked but the system and its images, none past an icon's size, and only
  images the system uses are kept. Drawn symbols always travelled with the system and still do.
  (fflate, new to the app, reads and writes the zip.)
- **Solid dice in DICE_TRAY.EXE (6c4b2b).** The tray's see-through wireframes are now solid dice
  with every face printed, for every game: a coin for a d2, the usual shapes for d4 to d20, kites
  for any other even size and a long prism for an odd one (a d13). They are thrown by real physics
  (cannon-es, new to the app): tossed in from the tray's edge, tumbling, bouncing off the walls and
  each other and rolling to a stop, whatever the computer's own animation setting. The face that
  ends on top shows what the server rolled (a d4 face down, its number on the faces it shows), and
  everyone watching sees the same throw. The total shows as the last die stops, rather than after
  a fixed five seconds. A system's own dice show their symbols, drawings and icons; a bad die is in the
  theme's danger color, the rest in the roller's color. Dice now stay inside the tray: the old one
  let them bounce past its edges. The dice menu's standard dice + and − buttons are now named for
  screen readers ("One more d20").

- **Help on the DICE and ROLLS tabs.** Like every other builder page, both tabs now have a "?"
  beside each setting: on DICE, the presets, COPY FROM THE TABLE'S DICE, a die's name, faces and
  color, a face's number and symbols, the symbols' LOOK, MARK, CANCELS and COUNTS AS, and TEST; on
  ROLLS, each of the five steps and each special result, ADD, AGAINST, the bands, a change's cost,
  ROLLED BY and TEST ROLL. The HELP page's STATS & RULES topic and the tour now cover the dice and
  rolls, and its DICE reference explains a game's own dice.
- **A custom system's dice in the dice menu (6c4a).** While a custom system runs, its own dice (from
  the builder's DICE tab) appear in DICE_ROLLER under THIS GAME'S DICE, and the dice made with
  CUSTOM_DIE.EXE under THE TABLE'S DICE. Rolling them from the menu counts their symbols as a roll
  does: "Kestrel rolled 2×Good [✶ ✶✶ = 3 HIT]". A die's name follows each face in the log only when
  a roll mixes kinds ("[✶ Good ✕ Bad = ...]"); with one kind it is already said, so 1×dF logs as
  "[-1 = -1]" rather than "[-1 dF = -1]". The list follows a new version when the system is
  published again. The menu's dice rows now take the theme's colors. The DICE tab's draw pad has
  faint lines through its middle, down and across, to center a symbol by; pressing on a line
  still draws the square under it.
- **Rolls with the system's own dice (6c3).** On the ROLLS tab, the dice step now lists the system's
  own dice (from the DICE tab) under the usual sizes. With one picked, the roll can COUNT THE
  SYMBOLS: each pair cancels (a HIT against a MISS) and the roll reads what is left of the symbol
  you choose, so AGAINST 1 means at least one HIT left. TEST ROLL shows each die as the face it
  landed on, pictures and all. On the DICE tab, giving a numbered die more faces now numbers them
  on: a d6 made a d13 gets faces 7 to 13.
- **The DICE tab (6c2b2).** STATS & RULES has a DICE tab, between TABLES and ROLLS, for a system's own
  dice. Start from a preset (Fate's dF, a GOOD / GREAT / BAD set of symbol dice, a d6 with a word on
  a face), make a plain d6, or copy one of the dice you made with CUSTOM_DIE.EXE (its words become
  symbols). Give each face a number, symbols, both, or nothing. Each symbol has a name and a mark,
  can cancel another (a HIT against a MISS) or count as another too, and can look like its mark,
  one of the drawn icons, an uploaded picture, or a picture you draw yourself on a 16 by 16 pad,
  which is kept in the system and travels with it. TEST throws a handful on the server. Rolls use
  these dice next.
- **STATS & RULES as a map (System Builder, 5a3a).** FORMS / GRAPH in the top bar shows the same
  system as nodes and wires, read left to right: a stats group is one node with a row per stat (and
  the modifier a table gives each, so ATTRIBUTES lists STR 16 +1), each formula reads its inputs by
  the names players see, where each comes from, BEST of several, its text in those names and
  `= 12`, and a formula's mistake shows inside it. Values are worked out by the server, as FORMS
  shows them. Drag nodes on a grid (they stay put), fold a group to one line, zoom, FIT, a minimap,
  AUTO-LAYOUT, and a line under the map with the counts and the sample character.
  Your choice of FORMS or GRAPH is remembered. The map opens at a zoom that can be read, and takes
  every theme's colors.
- **Click a node to edit it (5a3b2).** A node clicked on the map opens a panel beside it with the very
  boxes FORMS has: a stats group with the modifiers its table gives, a formula's name, text, INSERT,
  value and alternative, a table's rows and TRY IT. A change there is a change in FORMS, and the map
  follows at once: a new wire, the new value. A house rule goes to HOUSE RULES.
  ×, Escape or a click on the map closes it, and the map slides a node the panel would cover into view.
- **UNDO and REDO on the map (5b1).** ↶ and ↷ in the map's toolbar, or Ctrl+Z and Ctrl+Y (Ctrl+Shift+Z
  too), take back what was done on the map and in a node's panel: a move, a fold, AUTO-LAYOUT (now one
  click), a change typed in the panel (one step for the typing, not one a key). A box being typed in
  keeps its own undo.
- **Wires drawn and cut on the map (5b2).** Drag from a stat's or formula's dot onto a formula and
  `+ @name` goes on the end of its formula; from a house rule, the formula gets one to use WITH that
  rule. Click a wire and CUT takes the name out of the formula where a whole formula is left (one
  name of a BEST keeps the others); where it isn't (a name inside `floor(...)`), the formula's panel
  opens to change it by hand. A name already read, a formula reading itself and a loop are refused,
  each saying why. Every one is the formula's own text, the same as typing it in FORMS, and undoes.
- **Modifiers as diamonds on wires (5b3).** Where a formula does something simple to one name on its
  way in (`@level * 6`, `@x / 2`, `floor(@level / 2)`, `ceil(...)`), a diamond on that name's wire
  shows it (×6, ÷2, ÷2↓, ÷2↑), and the input's row says it too. A node's panel lists them under ON THE
  WAY IN, each number changeable: that rewrites the formula's text, as typing it in FORMS would.
- **Add and remove on the map (5b4).** + ADD, or A on the map, searches what can be added: a formula, a
  stat in a group you pick, a stats group or a table, placed where you are looking with its panel open
  to name it. Rolls and choices show greyed, saying when they come. Delete removes
  the node picked. Each is the same edit as FORMS' own + and × buttons, and undoes.
- **Notes on the map (5b5).** + ADD → NOTE makes a note for you, pinned with a dashed line to the
  node you have picked and put in clear space beside it. Its panel is where you write it (up to 1000
  characters), choose what it's pinned to (or nothing) and remove it; Delete removes it too. Drag
  its square dot onto another node to pin it there, or cut its line to unpin it. Players never see
  notes. FORMS shows each one, read only, under the stats group, formula or table it's pinned to,
  with EDIT IN GRAPH to open the map on it. Notes travel in a shared system file.
- **Conditions written in FORMS and on the map (5b6a).** A condition (IF something THEN one number
  ELSE another) was shown but couldn't be changed. Now it has three boxes, IF, THEN and ELSE, in
  FORMULAS and in its panel on the map, with INSERT in each, and + CONDITION (or + ADD → CONDITION)
  makes one. A wire dragged into a condition opens its panel to add the name to IF and say how it
  compares; cutting one takes the name out of THEN or ELSE, never out of IF's comparison. A formula
  read only by a condition, or by a house rule's formula, now says so under "used by".
- **Something added lands in clear space.** A node added from + ADD went exactly where you were
  looking, on top of whatever was there. It now goes to the nearest place a cell clear of every node
  and group, and nothing else on the map moves (a map never arranged used to be laid out again round it).
- **PROBLEMS on the map (5b6b).** The map's bottom left corner counts the draft's problems (✕) and
  warnings (!), the same check as the PROBLEMS page, and opens to the list in the names players see.
  Click one to open its node and move the map to it; one on another page (WORDS, the sheet) goes to
  PROBLEMS. A node with a problem is outlined red. One warning is the map's own: a formula your
  customized character sheet leaves off that nothing reads either, so it would show nowhere.
- **TRY a house rule on the map (5b6c).** A house rule's node has a TRY ON THE MAP switch. On, the
  map's numbers are worked out with the rule on, by the game's own engine: the formulas wired to it
  use their WITH-rule formula (marked IN USE), their usual one and its wires go faint, and the line
  along the bottom says TRYING. It is never saved and never changes the game, so it works on an
  example too. The GM still switches rules for the table in the GAME tab.
- **Hover to see what is wired to what (5c1).** Point at a node on the map and everything it reads,
  however far back, and everything that reads it, however far on, stays lit with their wires in cyan;
  the rest fades. Formulas that only share an input with it fade too, so where a number comes from
  is plain on a busy map, and a wire is easier to pick out before clicking it.
- **Groups of your own on the map (5c2).** A formula's panel has a MAP GROUP choice: none, one of
  your groups, or + NEW GROUP. A group's title bar opens its own panel, to name it, take formulas out
  of it, or UNGROUP it (the formulas stay). Groups fold like the stats groups do. Only the map has
  them: FORMS shows a formula's group under it, read only, with EDIT IN GRAPH.
- **LINE UP a group (5c3).** A group's panel has LINE UP: its formulas stack in one column in the
  order they stand, left edges even, a cell apart, starting where the top one is. Undo takes it back.
- **ROLLS in the System Builder (6b1a).** STATS & RULES has a fourth tab, ROLLS: make a roll from a
  preset (D&D, PbtA, Blades, Vampire, Fate, CWN, CP:R, SR6), name it, and pick the stats, stats groups
  or formulas it is rolled by. Its five steps show in words, and TEST ROLL rolls it on the server for
  the sample character, showing the dice kept and dropped and what it came to. Editing each step comes
  next; the sheet's die buttons after that.
- **Edit a roll's dice, reading and result (6b1b1).** In the ROLLS tab, steps 1 to 3 are now boxes:
  each kind of dice (how many, the size including Fate dice, a name like Hunger), how they are read
  (sum, keep the highest or lowest so many, count successes at a face), what is added, a target with
  rolling under, and the bands the total is read on. TEST ROLL rolls it as it now stands.
- **Edit a roll's special results (6b1b2).** Step 4 of a roll is now edited too: exploding dice (on
  which face, only once, the first die only, a face that takes one away), naturals, matches (a pair
  of 10s adding successes), cancelling, a glitch, a named kind of dice's own effects, and the rule
  for rolling with no dice.
- **Edit what a player can pick before rolling (6b1b3).** Step 5 of a roll is now edited too: each
  choice's name, the dice it adds (kept highest for advantage, lowest for disadvantage, or simply
  joining the pool), what it adds to the total, and what it costs from which stat. All five steps of
  a roll are now made in the builder.
- **A custom system's rolls on the character sheet (6b2a).** Each stat or formula a roll is rolled by
  now has a ROLL button on the sheet, for players and for NPCs. A click rolls it on the server from the
  sheet as saved, into the roll log and dice tray like any roll. Choosing between rolls, and picking
  advantage or a push first, comes next.
- **Pick before rolling (6b2b).** Where a stat has more than one roll, or a roll offers choices like
  ADVANTAGE, its ROLL button asks first: which roll, which choices, then ROLL. Anything else still
  rolls on the first click. A choice that costs something (2 Stress) shows its cost and is off until
  the table can take it, which comes next.
- **Choices that cost something (6b3a).** A cost now either takes from a stat (a Fate point spent) or
  adds to one (Blades' push adds 2 Stress), picked in step 5 of a roll as TAKES or ADDS. Rolling with
  it changes the sheet, and the roll log says so: "(Push: +2 STRESS)". The chooser shows where the
  stat stands ("YOU HAVE 4", or "3 OF 9" for one that adds), and a choice the sheet can't pay is off:
  too little to take, or past the stat's highest. The server checks again before rolling. The Blades
  in the Dark preset's push now adds Stress, as the game does.
- **Conditions reach a custom system's rolls (6b3b).** A condition with a modifier on all rolls, set
  in the builder since conditions arrived, now changes every roll of the system's own made by a
  character with it on their token, players' and NPCs' alike. The roll log names it:
  "4 5 = 9 + 3 - 1 (HURT) = 11". It counts toward a target or band, so HURT can turn a hit into a
  cost. A modifier on one stat is still only shown, as before.
- **TEST ROLL under a condition (6b3c).** In the builder's ROLLS tab, TEST ROLL now has a switch for
  each condition that changes every roll ("HURT · ALL ROLLS −1"), to see a roll as a character with
  it would. Its note on what a choice costs now says when the cost adds instead: "At the table this
  adds 2 STRESS."
- **Rolls on the map (6b4a).** With GRAPH on, STATS & RULES now draws each roll as an amber ROLL node:
  what it is rolled by wired in (a whole stats group from one dot on its list), what its dice and
  adding read wired as a formula's are, the dice in a line ("2d6 + @this") and its bands. Click it
  and its panel is the ROLLS tab's five steps with TEST ROLL; a change there is a change on the tab.
  Cutting a ROLLED BY wire takes that stat off the roll; Delete removes the roll. Adding a roll from
  + ADD comes next.
- **Adding a roll on the map (6b4b).** + ADD (or A) on the GRAPH view now offers a roll from each
  preset: pick ROLL · BLADES ACTION and the roll appears with its panel open, as the ROLLS tab's
  preset buttons make it. Drag a stat's or formula's dot onto a ROLL node and the roll is rolled by
  it; a stats list has a dot of its own at its top for the whole group, every stat in it getting a
  die button on the sheet.

- **GO BACK TO STABLE.** On a dev build, the LOOK FOR DEV BUILDS box offers a way back. After asking
  first, it puts back the copy of your database made when you turned dev builds on, downloads the
  stable release and restarts on it. Nothing is deleted: the dev database is set aside beside it as
  `city.db.dev-<time>.bak`. Anything done while testing is in that copy, since the stable release
  hasn't been tested on data a dev build has changed. Where the app can't do it (no Docker socket,
  say), the box says how by hand.

### Under the hood (tidying)

- **Playwright 1.66** for the browser journeys, from 1.48. The map loading journey waits for the requests it held before it stops holding them.
- **Parts switched off, proven in a browser.** The third gap in e2e/COVERAGE.md is closed: a new
  browser test runs a custom system with every part on and checks what each shows, the player's
  BANK and HIT_POINTS buttons, their MAX HEALTH, ARMOR and SAVE_STATS, IMPORT on their sheet, and the
  GM's initiative tracker, PAY_PLAYERS, GIVE_ITEM and buy-back rate. It then publishes a version with
  those parts off and checks each one is gone for both, then turns them back on and checks they all
  return. The parts only the built-in games have (vehicles, cyberware, death saves, luck, XP) have
  nothing to hide at a custom table; NPC tiers waits for the NPC family.
- **Lists inside lists, the server's half (7a5a1).** A list can now say how it is picked: on its own
  (as every list was), only through the features that open it (a SOLDIER's SPECIALTY at level 3), or
  both (FEATS: one at creation, more from features). A feature opening a list says how many picks it
  gives. A pick made under a feature counts while that feature is unlocked; lower the level or take
  the class away and it is kept, waiting, its bonuses and levels gone until the feature unlocks
  again. Lists can nest as deep as they go, and the builder names any that open each other in a loop.
  The settings on the CHOICES page and the picks under features on the sheet come next.
- **Every health model, proven in a browser.** The second gap in e2e/COVERAGE.md is closed: a new
  browser test plays each of the seven health models a system can choose, one at a time. A player
  with a token hurts and heals it from HIT_POINTS (a pool under its own name, two tracks where
  damage past the second spills into the first, damage types marked lightly and heavily, harm
  levels where a full level moves harm up, a wound count down to INCAPACITATED, hit locations with
  their notes, and none, which says harm is conditions). The GM sets the second track's maximum.
  Another player watches from the chat's user list and sees only the picture: the heartbeat, a bar,
  the worst harm's name, which place is hurt. The test also reads what the server sends that
  player, and it never holds a number or a note.
- **Importing a list of choices, the server's half (choices import 1).** The server can now read a
  file of a list's options and their features (`[options]` name, description, requires;
  `[features]` option, feature, level, words, uses, refill) against the draft and say what it
  would add and change, each part from and to, without saving anything. As decided with the
  mockup: matched by name, nothing deleted or renamed; an empty cell leaves things as they are and
  `-` clears; a feature is found by its level too only when its name repeats (ABILITY SCORE
  IMPROVEMENT at 4 and 8); a line with a mistake (an unknown rest, a typo in a formula's @name, a
  level past 30) is skipped and named by its line, and the rest goes in; modifiers, rolls and the
  rest of what a feature does are never touched. The IMPORT button on the CHOICES page comes next.
- **Who sees what on a sheet, proven in a browser.** The first gap in e2e/COVERAGE.md is closed: a
  new browser test plays a custom system with a sheet the GM laid out. Its owner fills it in and
  can't change the field kept for the GM; another player, looking them up from the chat's user
  list, sees only the public lines, and the server sends their browser nothing else; the GM opens
  the whole sheet the same way and sets the GM's field, which the owner then sees. The way it looks
  a player up (GLOBAL_CHAT, their name, VIEW_PLAYER_INFO) lets later tests reach another player's
  token without clicking the 3D map.
- **Picking on the sheet, the server's half (7a3a).** The server now takes a character's picks
  from their sheet, checked as decided: a player picks for their own character while a list has
  room and the requirement is met (told why not, in words: "Mage needs INTELLECT >= 13"), sets
  their own class levels, and ticks a feature's uses off and back; only the GM takes a pick away,
  or picks past a requirement. Every save works out what the sheet will show: the picks and their
  levels, where each bonus comes from, each feature's uses left, and which options a character
  doesn't meet yet. A rest refills the uses of features it (or a rest it counts as) refills.
  Nothing kept beside a sheet's fields can be written by a player as a field. The CHOICES block on
  the sheet comes next.
- **A map of what the browser tests cover.** e2e/COVERAGE.md lists every option a GM can set in the
  System Builder, the server tests for its rules, and the browser test that proves it at the table:
  AT THE TABLE, BUILDER ONLY, or a GAP. An audit found most options built and tested on the server
  but never played in a browser (health models other than a pool, parts switched off, house rules
  at the table, conditions on tokens, who sees a sheet's fields, NPC tiers, currencies, most rest
  and roll options, sheet import). Phase 7 closes them one family at a time, and every piece that
  adds an option now adds its row and its proof at the table.
- **What a character's picks do to their numbers (7a1b).** A character's picks are now kept on
  their sheet, and the server works out what they do on every save. Each class picked has its own
  level (`@soldier_level`), a levelled list adds them up (`@classes_level`), and `@level` is the
  total, unless the system already has its own level, which keeps meaning what it always did.
  Features unlock by level, and their modifiers reach the numbers: a stat stays as the player typed
  it while formulas and rolls read it with its bonus (CON 14, +2 HARDY, read as 16), and a formula's
  own bonuses are added before anything reading it. Nothing is written into a stat, so taking a
  pick away takes its effects with it. A modifier's amount reads stats and levels, never a formula,
  so nothing can go round in a loop. PUBLISH's preview shows what a changed feature does to each
  character. Players can't write their picks as a plain field; picking on the sheet comes next.
- **Choices and features, the format (7a1a).** The first piece of Phase 7 (approved mockup,
  2026-10-27): a system can now hold the lists a character picks from (classes, backgrounds,
  feats, playbooks, in the game's own words) and the features each pick gives. A list is picked
  once, so many times or any number; it can be levelled, with features unlocking by level, and
  taken more than once, for multiclassing. An option can have a requirement. A feature can change a
  stat, formula or health field, have uses a rest refills, give rolls or a change to a roll, open
  another list to pick from, or just be words, several at once. All of it is checked like the rest
  of a shared file and travels in it beside the system, so a builder from before choices still
  installs it. PUBLISH says when a version changes them. Nothing uses them yet: what a character
  picks, and what that does to their numbers, comes next.
- **Browser tests steady on CI's slower machines.** Every browser test now has two minutes, not
  one: tests of 15 seconds on a desktop ran past a minute on CI. The dice tray's no-queue test
  sends its two quick rolls with the tray already open and nothing drawn between them; drawing the
  first throw held the page long enough that the second started a throw of its own (seen locally
  with the CPU slowed 8 times). And two tests that waited 800 ms for a sheet to save before rolling
  from it now wait until the server has it.
- **The builder's browser journey covers Phase 6.** The test that builds a system on screen from
  + NEW now also makes a roll on ROLLS (a save with a target, rolled by its stat, its players told
  only the verdict), and after the game switches to it, a player rolls that save from their sheet:
  the player is told SUCCESS or FAILURE, the GM what it was against too. It has three minutes to
  run: CI's slower machines took it past the usual one.
- **Backend tests run their database queries in order.** The test database was in sqlite's
  parallel mode, where on a busy machine a query sent later can be answered first; tests that
  waited a number of database rounds could then check too soon, and failed on CI only. It is
  now serialized, so those waits mean what they say.
- **Every roll named for the dice tray's board, and CWN saves judged (6c4d3).** The rest of the
  table's rolls now say what they were for too: sheet rolls by their skill or save, ability rolls,
  initiative (in the game's own word for it), rests by name, ramming, and Shadowrun's drain with
  the stun it did. A custom system's roll is named for the field rolled (PHYSICAL SAVE), or the roll
  where there is none. And a Cities Without Number save now says whether it met the number on the
  sheet: "rolled Physical Save [14] — vs 12: SUCCESS", in the log as on the board.
- **What each roll was for, for the dice tray's board (6c4d2).** The built-in games' rolls now
  tell the tray what they were for and what they came to: an attack's TO HIT and whether it was a
  HIT or a MISS, its DAMAGE (DOWN, ARMOR HELD, a critical injury), Shadowrun's DODGE, a death save,
  stabilizing someone, and a spell by its name. An attack's rolls already land as one throw, so the
  board can show them together. Nothing shows them yet: the 16 by 2 board comes next.
- **Words for the dice tray's board (6c4d1).** A custom system's roll now tells the tray what the
  log says it came to (SUCCESS, FULL, NATURAL 20), and for symbol dice what is left (2 HIT · 1 EDGE,
  or NOTHING LEFT); the table's word dice send their faces (APPLE · PEACH). Nothing shows them yet:
  the tray's new 16 by 2 board comes next.
- **No waiting line in DICE_TRAY.EXE (6c4c).** A new roll no longer waits for the one before it to
  finish: it cuts straight in, and the roll it cut short goes into the record at once, so nothing
  is missed. One person's rolls made a moment apart, such as an attack's to-hit and damage, land in
  one throw together, each die in its roller's color, and every screen groups them the same way.
- **An ANIMATION toggle in DICE_TRAY.EXE (6c4b3b).** In the tray's title bar: on (the default), every
  throw rolls; off, the dice show already at rest and the total at once. It is kept on your
  account, so it follows you to any computer you sign in on; someone not signed in keeps it in
  their browser.
- **Settings kept on your account (6c4b3a).** A player's or the GM's own settings can now be kept
  on their account, so they follow them to any computer they sign in on. The first is the dice
  tray's: whether throws roll or the dice are shown already landed, starting on roll. Everyone
  signed in reads and changes only their own, and only settings the app knows, each with one of
  its choices. Nothing on screen yet: the tray's switch for it comes next.
- **The new dice tray's dice and throw, worked out (6c4b2a).** The shapes for a die of any size,
  what is printed on each face, and a whole throw worked out from the roll's seed: dice tossed in,
  bouncing off the floor, each other and the tray's walls, and rolling to rest with the server's
  face up. The walls are now the edges of the tray as it is shown, less each die's size, so a die
  can no longer bounce past the window's edge as the old tray let it. Every screen works out the
  same throw. Nothing on screen changes yet: the tray draws it next.
- **Every roll says how its dice landed (6c4b1).** Each roll sent to the dice tray now carries the
  face every die landed on, the faces themselves for dice that aren't numbered 1 to n (Fate dice,
  the table's CUSTOM_DIE.EXE dice, a system's own dice and the looks of their symbols), and one
  random seed for the tumble. Nothing on screen changes yet: the new 3D tray will use it so the dice
  land on the server's result and everyone watching sees the same throw. A test holds every roll
  the server sends to it.
- **A symbol's look (6c2b1).** A dice symbol can now look like a picture instead of its mark: one of
  the drawn icons, an uploaded image (as condition icons are), or a 16 by 16 drawing made in the app,
  kept in the system so it travels in a shared file. The log still writes the mark. The DICE tab,
  with its drawing pad, comes next.
- **The DICE tab's workings (6c2a).** Behind the coming DICE tab: making, changing and removing a
  system's own dice and symbols (each edit checked against the server's own rules), three presets
  to start from, copying one of the table's CUSTOM_DIE.EXE dice into a system (its words becoming
  symbols), and a TEST that throws a handful on the server. Nothing to see until the tab itself.
- **A system's own dice, rolled (6c1b).** The server now rolls a system's own dice: a roll can use
  them alongside dice of any size, and a new way to read them counts their symbols, cancels each
  pair (a HIT against a MISS) and reads what is left: at least one HIT left succeeds. The log shows
  each face's marks and what was left ("✶◆ Good ✶ Good ✕ Bad = 1 HIT, 1 EDGE"). Making the dice
  on screen (the DICE tab) comes next.
- **A system's own dice, the data (6c1a).** The first of the dice pieces (approved mockup, 2026-10-21):
  a system can now hold its own symbols (HIT, MISS, a mark for each, what cancels what) and dice
  whose faces show numbers, signs or symbols, checked like the rest of a shared file and carried
  in it beside the system, so a build from before them still installs it (checked with the dev
  build's own reader). Nothing uses them yet; rolling them, and the DICE tab, come next.
- **Every roll on the server's secure dice (6d).** The built-in games' sheet rolls, NPC rolls, pool
  rolls, an attack's to-hit and a vehicle's ram now roll on the operating system's random source,
  as damage, initiative and a custom system's rolls already did. A test holds every file that rolls
  to it, so none can go back. Nothing changes in how anything rolls.
- **Rolls of a system's own, the engine (6a1).** The first piece of Phase 6 (roll styles): the server can
  now roll what a GM describes, with dice of any size, Fate dice and named dice like Hunger, read as a
  sum, the highest or lowest kept, or successes counted, with a target or bands and exploding dice.
  Nothing uses it yet; the builder's ROLLS tab and the sheet's roll buttons come next.
- **Special results for those rolls (6a1b).** Matched dice (a pair of 10s, doubles), ones that cancel
  successes, glitches, a named die's own effect (a Hunger 10 in a critical is messy), and the rule for
  rolling with no dice (roll two, keep the lowest, never a critical).
- **Choices before rolling, and the presets (6a1c).** Advantage and disadvantage (cancelling each
  other), a push for more dice, a bonus to the total, each with what it costs; and the rolls the builder
  will start from: D&D, PbtA, Blades, Vampire, Fate, CWN, CP:R and SR6. The CWN, CP:R and SR6 presets
  roll exactly as the app's own code for those games does, checked with the same dice.
- **Rolls are part of a system (6a2a).** A system can now hold its own rolls, each saying which stats,
  stats groups or formulas roll it, checked like everything else in it. A shared system file carries
  them beside the system, so a builder from before rolls still installs the file (checked with the dev
  branch's own reader); installed here, they come back with it.
- **A custom system's rolls at the table (6a2b).** The server now rolls a custom system's own rolls
  from a character's stored sheet, reading the stat rolled, its modifier, and a skill's ability and its
  modifier, on the secure dice, into the same roll log and dice tray as every roll (named dice and Fate
  dice shown as themselves). The sheet's die buttons come next; a change that costs something waits
  until the table can take the cost.
- **The click check reaches STATS & RULES' other tabs.** The browser test that clicks every control in
  the builder now visits FORMULAS, TABLES and ROLLS too, not only STATS, with a Blades and a Vampire
  roll made so every step of a roll is checked, and NPCS' TIERS tab. Nothing changes in the app.

- **A shared system file installs on a builder from before the map.** A .citysys file now carries
  the graph view's layout beside the system rather than inside it. A builder from before the map
  reads only the system, so it installs and publishes the file as it always did, its map laid out
  afresh; a builder with the map puts the layout back. Checked against the dev branch's own reader.

- **STATS & RULES' controls shared (5a3b1).** Nothing to see: the boxes that edit a stats group, a
  table and a formula are now one copy that FORMS lays out, ready for the graph view's node panel to
  show the same ones, so an edit made from the map is the very same edit as one made in FORMS.

- **The System Builder's graph view as logic (5a2).** Nothing to see yet: the builder can now read
  a system as the map will draw it (a node for every stat, table, house rule, formula, condition
  and note, a wire for each name a formula reads, stats grouped as on the STATS tab), lay it out in
  columns on a grid, and write moved nodes and folded groups back into the system. Its reading of
  formulas is held to the server's own over every built-in example and sixty random systems. The
  map itself comes in 5a3.

- **The System Builder's graph view can be saved (5a1).** Nothing to see yet: a system can now
  hold the map's layout (where each node sits, groups of formulas, which groups are folded, and
  notes), checked as strictly as the rest of a shared file, carried in a .citysys file and never
  sent to players. Nothing done in FORMS can make a problem in it. The builder also remembers
  whether STATS & RULES was last shown as FORMS or GRAPH. The map itself comes in 5a3.

- **A conditions test no longer fails on a busy machine.** It read a token's condition chips as soon
  as they appeared, but the rounds left arrive a moment later with the server's reply, so under load
  it sometimes read POISON before it said POISON 2R. It now waits for them. Nothing in the game changes.
- **Version 2.0.0, for the System Builder's dev builds.** The version is now 2.0.0, ahead of the
  1.14.6 release, so its development builds are 2.0.0-dev.1 onwards and are offered to any install
  that ticked LOOK FOR DEV BUILDS. 2.0.0 itself is the release they lead to.
- **The server keeps the mods fitted to each implant.** Its reading of a cyberware row had
  drifted from the sheet's and dropped the list of fitted mods (a Tailored Interface, say), so
  anything the server read and wrote back would have lost them. It now reads rows exactly as the
  sheet does, held together by a test.
- **The proxy check in CI downloads nginx from Google's Docker Hub mirror.** Docker Hub refuses
  downloads without a login once GitHub's shared machines have used up its limit, which failed
  three runs in a row. It's the same official image, so the check is unchanged.
- **A LUCK test no longer fails on a busy machine.** It checked that a roll spent the declared LUCK
  by reading the sheet the moment the roll was announced, but the spend is written alongside the
  announcement rather than before it, so on a slow CI machine it sometimes read the old value. It
  now waits for the spend to land. Nothing in the game changes.

- **The README's map of the code is complete again, and kept that way.** Its Project Structure had
  fallen behind: 202 source and test files weren't in it, and 28 lines put a file in a folder it
  wasn't in. Every file now has a line saying what it is for, the misplaced ones are where their
  files are, and several out-of-date descriptions are corrected. A new test reads the tree and
  fails if a file is added without a line, or a line names a file that has gone, so it can't fall
  behind again unnoticed.

- **A token-sharing test no longer fails on a busy machine.** It checked a moved token's position
  after waiting a fixed number of database rounds, but the database doesn't always answer in the
  order asked, so under load it sometimes read the position before the move was written. Tests
  that expect a move now wait for the token to arrive. Nothing in the game changes.

- **The backend and frontend no longer list the whole project as a package they need.** Each had
  a `mapsystem` dependency pointing back at the project itself, which nothing used. Installing it
  linked the project into its own `node_modules` in a loop, so file searches crawled, and the
  server image linked to the container's root folder. Both are gone; nothing the game does
  changes.

- **A bank test no longer fails on a slow machine.** It waited a fixed number of steps for a
  payment before the GM's own edit of the same account; on a slow test machine the payment landed
  later and overwrote the edit. It now waits for each to land. Nothing in the game changes.

### Changed

- **The GAME tab, a page at a time.** It had grown into one long column. Now the game you are running and SYSTEM BUILDER are at the top, with four pages under them: PLAY (paying,
  giving, experience, rests, the NPC library), RULES (HOUSE RULES, CONDITIONS), MONEY (shops, catalogues, the bank) and TABLE (tokens,
  who switches characters, clearing history). A setting is a row, with its explanation behind the ? and its choices as buttons. HOUSE RULES and CONDITIONS
  fold away, HOUSE RULES saying how many are on, and one you switched but haven't applied waits while you look at another page. The tab opens on the page you
  were on last. A battle map's GAME tab is now the same one, so AWARD_EXPERIENCE, SHOP_CATALOGUES and the rest are there too. Two settings have shorter
  names: PLAYERS_SWITCH_CHARACTERS is PLAYERS_SWITCH, and BUY WITH MONEY YOU DO NOT HAVE is BUY ON CREDIT.
- **Shorter damage and roll lines in the log.** A line now shows only the dice that counted, so parts that came to nothing, such as `+ 0` or dice another branch would have rolled, are left out.
- **More room in a game you make.** A system can hold 600 items instead of 200, and 40 lists of choices instead of 20.
- **The logo on the sign-in screen rocks from side to side** instead of turning all the way round, so CITY_NET never shows you its back.
- **QUICK_ACCESS lists no NPCs.** It listed friendlies and left out enemies, so whoever was missing was an enemy. Click an NPC on the map to open it, and the GM has them all in NPC_LIBRARY.EXE.
- **A token's health goes right around it.** Every token's health bar follows its edge, equally close on all of them, with temporary health in a thinner one outside it. On the city map it stood a token's width away, and on a battle map in one large ring whatever the token's size.
- **Cleaner tokens on the map.** Flat color, clear edges, a faint halo, and a core in every one: a player's turns against its outside, a friendly's glows and beats slowly, an enemy's dark one can be seen now. Each side keeps its own shape and turns as it did, no faster on a fast screen. A selected token has white edges and keeps its color, and an enemy stays red however far out the camera is. None of them goes through the street, the water or a road any more.
- **CHARACTER_SHEET on the sidebar.** One click opens your sheet, in place of the heart that opened HIT_POINTS, which your sheet already has. It blinks for a new character or a level up. A token's window still has its HEALTH folder.
- **Windows stop at the sidebar.** They no longer slide under it. When one of its panels opens, the windows it would cover move over, and go back where they were once it shuts.
- **CITY_GENERATOR on four short pages.** PLAN has the layout, zoning, area and seed, STREETS the roads, bridges and water, BLOCKS what goes on the blocks, and RESULT what the city got. It was one list about four screens long. The buttons under
  them stay in the same place, with a line that sums up what is made next. Each setting is one line with a ? that explains it, and a cog opens its details right under it. After GENERATE_CITY_GRID or REGENERATE it goes to RESULT by itself.
- **METROPOLIS is the layout the generator starts on,** first in the list. The older layouts are under it, and work as they did.
- **Clearer names in the generator.** EXCLUDE_ROADS is now ROADS: ON or OFF, CORPORATE COURTS is TERRACES, CORPORATE CAMPUSES is CAMPUSES, and CAMPUS INFILL is INFILL. Settings that do nothing with a legacy layout aren't shown there.
- **A CITY tab in order.** The city generator comes first, with the tools for building by hand in BUILD_CITY, how the map looks in MAP_SETTINGS, and everything that deletes in CLEAN_UP. Each folder opens and shuts and stays the way you left it, and
  every tool has a ? that says what it does. ADD_ENEMY and ADD_FRIENDLY stay in sight. CUSTOM_STRUCT is now called COMBINE_STRUCTURES, which is what it does.
- **CLEAR_MAP on the CITY tab.** The same as NEW_MAP in CITY_DATA_BASE, with the same questions first.
- **DRAW_WATER without two buttons that did nothing.** Water is saved when you let go of the mouse, so SAVE_WATER_BODY and CLEAR_DRAWING had nothing to work on.
- **Structures and trees are drawn in one color.** The older building styles had red and yellow crates, white balconies, blue windows and gray lots, and every tree was the same green, whatever the theme. They now take the theme's color, or their district's, on the maps you already have too.
- **The map is lighter to draw.** Every building was drawn a second time, almost see-through, as the box that is clicked. The box is no longer drawn and is still clicked: a fifth to a quarter less work for each frame on a computer without a graphics card, about a tenth on one with.
- **Bridges and overpasses blend in with the streets.** The lines of everything that belongs to a raised road are now as dim as those of the sidewalks: its edges, walls, rails, legs, pillars, lamps and cables. They were as bright as the buildings, and so many
  of them close together that a highway outshone the city around it. The towers, gates and arches of a bridge are still as bright as the buildings, and a bridge that has turned purple keeps its color at full strength.
- **Roads along the water are crisper in METROPOLIS cities.** LAKE, COAST and RIVER now have longer straight banks and cleaner bends, and the street beside them follows. A street that ran along another and hopped onto it
  at the last moment now joins it at a slant. The same seed gives a slightly different shore, and streets near it, than before. Cities with no water keep their layout but for a few of those joins, and maps you saved stay as they are.
- **ROUNDABOUTS belong to the streets of a METROPOLIS city.** They are truly round now, as wide as the widest street that
  meets there, and every street leads straight in with a stretch of road before the next junction. Two junctions that sit
  almost on top of each other become one roundabout. Turning them on no longer undoes the waterfront streets: the city stays
  as its seed makes it without them, and only the places with a roundabout change. Each island has its monument or trees, and
  nothing else is built on one. Other layouts keep the roundabouts they had.
- **Loading a large saved map takes a fraction of a second.** A METROPOLIS city of 3,800 buildings took 7 seconds to load, and as long again to come back with UNDO, because each building was written to the disk by itself. Both now take under a quarter of a second, with every building exactly as it was saved.
- **Sidewalks end neatly at a bridge in METROPOLIS.** Beside a bridge the sidewalk was cut off in line with the end of the street, which often left a small notch or a loose corner next to it. It now goes around the end of the street on both sides and closes against the side of the bridge. It shows on every city with the joined streets as soon as you update, with no need to generate it again. Older maps look as they did.
- **No more dead ends in METROPOLIS.** Beside a river or coast, the waterfront road stopped short of the edge of the map and the street along the edge stopped at the bank. Each now goes on to the street that makes the most sense, mostly the two together in a proper corner, and is cut back to its last junction only if there is no way on. Older buildings left on the map are never built over. A street along the edge also no longer runs across a river's mouth without a bridge. Existing maps are unchanged: generate again to get it.
- **Water stays clear of the streets in METROPOLIS.** Streets beside a river, lake or coast could hang over the water, and so could sidewalks at the ends of a bridge. Once the streets are final, the shore now moves back from every street and sidewalk and leaves a bank between them. Its corners are curved too. Water you drew yourself is never changed. A bridge that only cut across the very tip of a lake is left out, because the road beside it already goes around. Maps you already have keep their shore until you generate them again.
- **METROPOLIS lays one road where two did the same job.** Beside water, a street and the waterfront road could run around the same scrap of land, too small for any building, or lie half on top of each other. Now only the
  shorter, straighter one is laid, as wide as the wider of the two. A street that stopped just short of the next one now reaches it. Existing maps are unchanged: generate again to get it.
- **Streets in a new METROPOLIS city join cleanly.** However many meet, and at any angle, they are one piece of road: rounded corners, one curb and one sidewalk around it, and center lines that stop at the junction. Forks and streets
  beside a river or a bridge were drawn over each other before. A road you draw onto one of these streets joins it the same way. Cities you already have, and every other layout, look as they did.
- **Moving around the map is steadier.** Drag, and the ground stays under your mouse at the same height; let go in motion and it glides to a stop. The wheel zooms toward your mouse at an even pace,
  whatever you clicked before. W and S now go forward and back over the ground as the up and down arrows do (W used to climb), keys are quicker the higher you are, and just as fast on any screen. Dragging, scrolling
  or a key takes over from a zoom under way.
- **Battle maps move like the city.** One opens with the whole map in view, the wheel zooms toward your mouse, and WASD and the arrow keys work. In QUICK_ACCESS, ⌂ is SHOW_WHOLE_MAP there. A new enemy is placed in the middle of what you
  see, not of the map.
- **NAV_CONTROLS says how to move, on the map you are looking at.** It now has the keys, going to a place and touch screens, and leaves out rotating on a battle map.
- **ATTACH asks first** when the token already uses another NPC's sheet.
- **Who is dead is told their player and the GM alone.** Everyone else sees them down, as before they died: on the map, in the
  HEALTH window, in the heal picker and in the log, where the GM's DEAD by hand was said to everyone. A STABILIZE or a healing
  sent to them says only that it does nothing. A player given editing no longer reads anyone else's death or their count of saves.
- **NPC_LIBRARY.EXE is a proper window now.** Your folders are down the left, with ALL and UNFILED on top, and the open one's NPCs are on the right as a list or as pictures (ICONS).
  Press NAME, HP, FOLDER or ON THE MAP to sort. Pick one NPC with a click, or several with Ctrl, Shift or their boxes, then OPEN, PLACE, MOVE TO or DELETE them with the buttons at the
  bottom; a double-click opens a sheet. PLACE puts up to ten down at once, side by side. DELETE asks first and says how many tokens on the map would be left with no sheet. A new
  folder's name is typed in the window instead of a browser pop-up, and everything follows your theme.
- **Max health and armor class are set on the character sheet.** AC is now clicked and typed on the sheet, as MAX health is: melee and, in games that have one, ranged. Leave ranged blank for the same as melee. MAX HEALTH, ARMOR_CLASS and SAVE_STATS are gone from the token panel, which keeps the token itself and its color.
- On dry rectangular METROPOLIS maps with HEAVY overpasses, local streets now meet cross streets before the reserved approaches. The boulevard and main avenue remain at ground level.
- **Mesh Lines** defaults to off. The server remembers the GM's choice alongside Sidewalks and Signage and shares it with players, including those who join later.
- **City Generator** groups location refreshes during large uploads. Players receive the latest saved locations after a pause, including when generation stops partway through.
- Small city plans fill plots in one pass. Larger plans pause between groups of plots so the browser can respond, with an earlier switch for maps with water. Generate and Regenerate stay disabled until the current run finishes.
- City generation saves each location batch in one SQLite transaction. A failed batch leaves no partial rows or undo entry.
- METROPOLIS reserves street frontage for standalone garages before ordinary buildings claim it. Garage Density scales the target with map area, favoring busy urban and corporate districts while spacing garages across neighborhoods. Existing maps change only when generated again.
- CITY_GENERATOR now retains rectangle and drawn selections separately. Edit Width and Depth after dragging to resize around the center. METROPOLIS shares settings rules with the generator, explains inactive choices and separates street parking, alley bays and Garage Court. Garage placement currently requires Open Courts.
- **Text size reaches more of the app.** The GM's admin panel, confirm boxes in the middle of the screen, and the pop-up on a resistance chip now grow with TEXT SIZE too. READABLE and DYSLEXIA FRIENDLY keep their own letter spacing instead of the terminal's wide one, so they read better and fit. The health box on the sheet makes room for wider fonts: HEAL and DAMAGE no longer run into the numbers, and HP DETAILS sits under them.
- **One ⚔ ATTACK in games made in the builder:** a token's window offers a single ATTACK, as the built-in games do, in place of MELEE and RANGED (which stay in the plain generic game). Starting an attack also turns the player's sheet to ACTIONS by itself, in SHEET.EXE and the CHARACTER_SHEET tab alike, so their weapon's HIT is right there.
- **A spell's MATERIALS say which are KEPT.** One a cast takes says USED, as before; one it only needs, like a focus, now says KEPT, on the sheet, in SPELLBOOK.EXE and in the builder's preview, so it's plain why casting doesn't offer to use it.
- **GEAR is a plain list.** In games made in the builder, a thing's HIT, DAMAGE, FIRE, RELOAD, USE and uses are on the new ACTIONS tab, where everything equipped is; GEAR keeps what it is, how many, where it is carried, WEAR and ATTUNE, its other columns and its card. A thing with something to act with that isn't equipped has an EQUIP button: one click puts it in hand and on ACTIONS. Spells are not on GEAR at all: CASTING, every spell you can cast and the PREPARED count (with the GM's box for it) are on ACTIONS, and the rest of the book in SPELLBOOK.EXE, opened from there. TRY IT's ADD EVERY ITEM now gives things already in hand.
- **The RULE LIBRARY is higher up in the builder:** after STATS & RULES and before CHOICES, as what it switches on is then used on CHOICES and ITEMS. The tour and HELP follow it.
- METROPOLIS now has collapsible Alley Details for service markings, utility equipment, dumpsters and crates, loading areas and optional delivery vehicles. Adjust density independently of Parking. Corporate Campus and Open Court paths now show 2.5 units of paving with six units clear for access. Reload existing maps to see the change.
- Narrowed service alley pavement to 1¼ local traffic lanes even on existing maps. Newly generated blocks keep six units clear for access. Pedestrian court walks retain their full width.
- Service alleys now show tapered gutters, drain grates and inspection covers. Court walks use shorter paving slabs. Existing saved lanes receive these details when rendered.
- METROPOLIS Open Courts now mix compatible Architecture 2.0 and custom buildings. Assign Residential or Storefront in + CUSTOM_STRUCT for all three layouts, or Civic for Market Court. Both role menus explain where the selected model can appear.
- METROPOLIS street rows now mix compatible Architecture 2.0 models and saved custom structures. Assign Residential, Storefront or Workshop in + CUSTOM_STRUCT and enable Alleys. Deep Balanced rows can place a workshop at the back. Corporate Campuses can stay off.
Renamed the premade design selector to Architecture 2.0.
METROPOLIS Details now uses matching on/off buttons for Alleys and Parking. Corporate Courts lists all features included in each preset.
Mixed METROPOLIS cities now vary street rows by neighborhood. Denser blocks pair storefronts with rear housing. Lower-density blocks have wider gaps, more homes and a wider service lane. On tapered blocks the lane follows the midpoint between streets.
The City Generator keeps Generate and Regenerate visible as you scroll. Metropolis Details, Roads & Water and Generation Area collapse independently. Corporate Courts now uses four labeled radio choices, and Roundabouts appears with the other road settings.
Street crossings and T-junctions with enough room now have rounded corners, connected sidewalks and a clear center. Sidewalk seams stay perpendicular to straight streets through bends. The map draws them automatically on existing and newly generated streets.
The City Generator groups the six original layouts under Legacy and METROPOLIS under 2.0. The result dialog follows the active theme, and the generator labels and Regenerate button use the selected palette.
The city generator now shows layout and zoning first, groups METROPOLIS settings together, and keeps parking, court and infill choices when the dashboard is hidden. Check the parking status before generation and the street and alley counts afterwards.
In METROPOLIS with MIXED zoning, newly generated buildings along the diagonal boulevard turn to face the road where space allows. Parks and reserved corporate plazas keep their orientation. Existing maps stay as saved.
New METROPOLIS cities with MIXED zoning group industry near a freight hub and favor tall offices near the center, main roads and waterfront. Regenerating a mixed city with the same seed can change its buildings, parks and ponds. Existing maps stay as saved.
- **LEVEL UP: points or a Feat, picked right where the level brings it.** An ability increase used to say "2 points to spend, or a Feat, in ABILITY INCREASE" and leave you to find that step. Its card in LEVEL_UP.EXE now has two buttons, 2 POINTS TO SPEND and A FEAT, and the one you press opens its options under it. Swap as often as you like: each side remembers what you had, and only the one showing counts when FINISH locks it in. A line at the bottom says what FINISH is waiting for or what it will take. A game with only points, or only Feats, shows them without the buttons. The ABILITY INCREASE step is gone, so most levels are one step shorter, in the GM's FILL IT IN FOR THEM too.
- **Spell slots and SPELLBOOK stay in view (9d6d3d):** on GEAR, the CASTING band (your spell slots) now stays at the top as the gear scrolls under it, and the SPELLBOOK ▸ button sits in its head, so neither is a scroll away. A character with spells but no slots keeps the button on the SPELLS band.
- **A spell's SAVE moved to its DAMAGE line:** "= 11 FIRE DMG → 5 FIRE DMG on a save", what a made save leaves worked out where the SAVE says HALF (each damage type halved, rounded down), then the SAVE's words on a line of their own under it: "SAVE: MIGHT · DC 8 + PROF + WITS". The cast's own line no longer repeats it.
- The CASTING band's spell slots are bigger, and pressable: click one to spend it, or click a spent one to put it back if it was used by mistake. A pool of points has − and + beside its count.
- GEAR's SPELLS band shows only the spells that can be cast now (cantrips, prepared, always ready), with how many more wait in the book and the SPELLBOOK ▸ button at its head (it was over the gear); the rest are prepared in SPELLBOOK.EXE. FIND still finds every spell.
- Spells have a **SPELLS** band of their own on GEAR, first, under CASTING, instead of sitting with the gear in USABLE or EQUIPPED (9d3c; as the approved mockup draws them).
- **Clearer words in NEW CHARACTER.** A list's step now says how many to pick ("Pick one.", "Pick 2.", "Pick up to 1." or "Pick any number.", from the list's PICKS or AT START) and that a greyed-out option shows what it needs. The KITS step says the same of a kit, and the GM's says they can pick one whose needs aren't met. It used to say "One you don't meet is off, saying what it needs."
- **SIGNAGE is off until a GM turns it on.** It used to start on. A GM who likes the signs ticks SIGNAGE on the dashboard's CITY tab once, and it stays on.
- **The builder's tour and HELP know Phase 8.** The first-time tour now stops at DAMAGE TYPES and RULE LIBRARY, and its TRY IT step says what TRY IT does now. HELP's page topics say what Phase 8 added (a condition's number and EACH TURN, resistances, what a hit does, STABILIZE and STABLE MEANS, improvements, SOLD AT and your own shops, TRY IT playing the sheet), and a new topic, A HIT, START TO FINISH, follows an attack from the map to the target's HP and the DYING box.
- **TRY IT's sheet has more room.** The page grows wider on a wide screen, so the GEAR tab fits more in a row, and the dice tray sits centered under the sheet.
- **TRY IT tries resistances.** THE GM'S HAND gives the TRY IT character a resistance, immunity or vulnerability by hand, and HEALTH's DAMAGE takes a damage type: the hit is worked out through every resistance the character has (its features and items, conditions on it, and those given by hand) as the table works one out, the line saying what met it ("RESISTS FIRE: 6 → 3 · TAKES 3 OF 6"). HEAL, TEMP and MAX are the sheet's own strip's now.
- **TRY IT's sheet has the players' vitals strip.** Under the HP bar, as on SHEET.EXE: HEAL, DAMAGE, CURRENT / MAX, TEMP typed in place, HP DETAILS, + CONDITION, the AC and REST. Each works on TRY IT's made-up character, in step with the HEALTH panel and THE GM'S HAND, and nothing reaches the table.
- **THE GM'S HAND on TRY IT: XP and conditions.** GIVE XP (or GIVE A LEVEL in a milestone game) to the TRY IT character, as the GM whichever way the switch is, then LEVEL UP as a player would. PUT ON any of the draft's conditions at a number, change it with − and +, TAKE OFF: each shows what it does at its number, the character's rolls and rests go by them, and an APPLIED one changes the sheet's numbers. Each is said in the TRY IT LOG.
- **TRY IT's dice tray, log, and player or GM.** Rolls on TRY IT now land in the players' own dice tray, fixed under the sheet: the 3D throw, the board and the history, exactly as players will see them, the draft's own dice included before it is published. Everything else (health, rests, what the GM gives) goes into a TRY IT LOG at the bottom of the right-hand column, never the table's. AS THE PLAYER or AS THE GM tries the sheet with that person's permissions and shows each roll in their words. LEVEL_UP.EXE on TRY IT, hidden behind the builder since the last change, now shows.
- **TRY IT uses the players' own sheet.** The character on TRY IT is now drawn exactly as SHEET.EXE draws it, and its buttons work: ROLL (with its changes and luck), the gear's DAMAGE and DICE, FIRE and RELOAD, picks and their levels, LEVEL UP (with the draft's improvements, which TRY IT couldn't show before), wearing, attuning and installing, spending XP and IMPROVE BY USE. Each is worked out by the table's own rules against the draft, and nothing is saved. THE GM'S HAND gives the character any of the draft's items, or ADD EVERY ITEM gives one of each, landing on the gear as a shop or GIVE.EXE lands them. Rolls go into TRY IT's log for now; its own dice tray comes next.
- **Picks with nothing under them on one line.** A feat or background with no level, features or gifts shows on the sheet as its name and DROP, not a card saying "Nothing unlocked yet".
- **A weapon's HIT in the WEAPON preset.** ITEM TYPES' + WEAPON now starts with an empty HIT column (DICE) before DAMAGE: where a weapon's to-hit goes (`1d20 + @might_mod`), shown on the sheet's GEAR as its +n button before its damage. Weapon types made before keep their columns; add a HIT column (DICE) to give them one. The hints for ITEM TYPES and a column's kind say so.
- **APPLY DAMAGE CONFIRM keeps the hit.** In a game made in the builder, a hit that reaches its target under CONFIRM now says "→ BOG GHOUL · RESISTS FIRE: 6 → 3 · WAITING ON ITS HEALTH · WOULD TAKE 7 OF 10" and is kept on the target, worked out as it was then, instead of only being said. The rows to APPLY or DISMISS it on the token's HEALTH come next.
- **The ✎ card in two columns where there's room.** In the CHARACTER_SHEET tab, a thing's card now lays out in two columns: its name, how many, its other columns and where it is on the left, its DAMAGE boxes on the right under the same DAMAGE word the table uses, DONE and REMOVE across the bottom. In SHEET.EXE it stays one column, with a weapon's two or more DAMAGE boxes now grouped together under DAMAGE.
- **Gear as a table.** On a game made in the builder, each item type on GEAR is now a table: its columns named once at the top, each thing a row. Every damage a weapon has sits under one DAMAGE head, a button each (1d8+7 ONE HANDED, 1d10+7 TWO HANDED). Where each thing is carried and its ✎ sit under its name. What the window is too narrow to hold folds under the row, a line each (RANGE, AMMO, NOTES), named as before; the CHARACTER_SHEET tab, wider, gives every column its own. A weapon's AMMO now says what you carry to reload it from, "18 / 20 FIRE RELOAD · ARROWS ×800 CARRIED", following every shot and reload, so you needn't scroll down to your arrows. The STASH, which mixes types, keeps its lines as before.
- **The attack box is in your theme's colors.** The DICE_ROLLER's ATTACK ROLL box drew red text on a dark red ground, with a red FIRE button and grey CANCEL ATTACK, whatever the theme, which was hard to read, for colour-blind players above all. It now uses the theme's own colors, like every other window.
- **HP DETAILS ▾.** The button under CURRENT / MAX / TEMP on the sheet said HIT POINTS ▾ (or a track's name), which read as a name for the numbers above it rather than a button. It now says HP DETAILS ▾, in your game's own word for HP, and opens the injury map, resistances and vulnerabilities as before.
- **The sheet's HEALTH drawer is shorter.** HP DETAILS ▾ under the sheet's HP box no longer repeats the heart monitor and the big HP numbers the box already shows. What's left is INJURIES, centered, opening the injury map in place, in SHEET.EXE and the sheet's own tab alike. The map's HEALTH window is as it was.
- **A shop's column heads work from the keyboard.** Each head (NAME, PRICE, DAMAGE…) can now be reached with Tab and pressed with Enter or Space to sort, shows a focus ring in the theme's color, and tells a screen reader how the column is sorted.
- **A game's own shops are set per game.** A building made one of a game's own shops (a Magican) is that only while that game runs: in another game it can be that game's Mechanic, and in a game that makes neither it is its ordinary building type again. Two games each making a "Magican" never mix. Saved maps carry which building is which shop in each game, and buildings set to a game's own shop before this were moved to every game that makes it.
- **"THE GM GAVE YOU" notices in one box, gone after 5 seconds.** Gifts now share one box, newest first, instead of stacking a box each, and each fades away 5 seconds after it arrives. Hover over the box (or tab into it) to keep it while you read; ✕ closes them all.
- **Slot and install counters only where they are used.** On GEAR, a counter like ATTUNED 0 OF 3 or CYBERWARE · STRAIN 0 OF 2 shows only once something on that sheet needs it, worn, carried or stashed, or while anything is still counted against it. A character with no cyberware no longer sees STRAIN 0 OF 0.
- **One line a thing on GEAR.** Each thing on the sheet's GEAR tab is now a single line: its name, how many, its values with ROLL, FIRE and RELOAD beside them, and where it is carried, still changed with one click. The ✎ at the end of each line opens its card (a click on the line does too), with NAME, HOW MANY, every column, LOCATION, DONE and REMOVE; one card is open at a time. A line with nothing filled in at all shows a dashed FILL IN, which opens the card at its first box, ready to type; a column left blank beside others means it doesn't apply, so it says nothing. A pick-one box such as GRADE is now as wide as its words, not the whole card. Anything worn, attuned or installed now sits in EQUIPPED, whatever band its type is in, and goes back when taken off. When something lands in a closed band (worn, bought or given), its header pulses briefly and stays lit until you open it; with reduced motion turned on, it is only lit. SHEET.EXE and the sheet's own tab are the same.
- **Long shop shelves stay quick.** A shelf with hundreds of lines now shows 200 at a time, with more as you scroll down, or press SHOW MORE. A line says how many there are, and filtering and sorting still cover every line. Typing in the filter no longer waits for the list to redraw. On a 1000-line shelf, sorting went from about 0.4 s to 0.15 s, and opening it from 0.6 s to 0.26 s. Saving a big catalogue is about five times faster.
- **The initiative tracker for a GM running several fights.** The tracker window now opens beside the INITIATIVE menu instead of on top of it, so ACTIVE COMBATS stays in view and the GM can jump from fight to fight with the tracker open. The menu's ACTIVE COMBATS, each COMBAT #n and the scene name on the tracker were drawn in the theme's border colour and could hardly be read in any theme; they now use its text colour. Jumping to a fight whose building has lost its battle map says NO_BATTLE_MAP_FOR_THAT_SCENE instead of doing nothing. Whose turn it is is also announced to screen readers. All found by new browser journeys: one fight with two players from START to END, two fights at once with the GM jumping between them, and one fight spread over two scenes.
- **The tracker counts ROUNDs in Generic and custom systems.** Its counter read TURN 3, though it counts laps of the whole order, which are rounds; Cities Without Number and Cyberpunk RED already said ROUND. It now says ROUND 3, a custom system's own word for a round where it renamed one (the WORDS page's ROUND, apart from its TURN), and Shadowrun still counts PASSes.
- **ID.EXE's conditions fold away.** The HEALTH folder shows a token's conditions as chips only. Clicking one opens it underneath with its rounds left, what it does and what it changes, and TAKE OFF for whoever can change the token, in place of the small ×. One is open at a time, and CLOSE or Escape folds it away again. Players looking at someone else's token can still open a chip to read what it means.
- **Conditions on the sheet in a row of their own.** The chips under the HP box now sit on their own row above + CONDITION, the AC and REST, so that line stays put as conditions come and go, and the row is only there while one is on. It holds two lines at most; past that the last place says "+N", which lists the rest. Clicking a chip opens it under the row with what it does and TAKE OFF, in place of the small ×. The same on SHEET.EXE and the CHARACTER_SHEET tab; the HEALTH window is unchanged.
- **Gear lines that fit the sheet (8a3c1).** On a built system with item types, the GEAR tab no longer scrolls sideways in SHEET.EXE: each thing is one compact line (name, how many, where, ✎ and ×) with only the columns it has written under it, ROLL beside its DAMAGE or DICE. A column left empty is one it doesn't have (no AMMO on a sword), and the builder says so beside each box. ✎ opens every column of a line as a box to change, one line at a time, closed with DONE; a line you add by hand opens that way. The standalone tab draws it the same, fitting more on a line.
- **The roll chooser is easier to read.** Advantage and Disadvantage are now one choice, with STRAIGHT ROLL picked to start, so you can't pick both (together they only cancelled out). Other changes, like a +1 or pushing yourself, are still switches you add on top. The ROLL button just says ROLL, and the buttons sit centered.
- **Items listed beside the one you're editing (8aL2).** The ITEMS tab now lists the items grouped by type, like CHOICES lists its options, with the open item beside them. Each type has its own +: + WEAPON makes a weapon, opens it and selects its name so you can just type. FIND narrows the list as you type. The open item shows its name, type and that type's columns first, then what only some items need.
- **The builder's ITEMS page is now three tabs (8aL1).** TYPES, SLOTS & INSTALLS and ITEMS, in the order a system is set up, styled like STATS & RULES. TYPES lists the types beside the open one, with how many items each has and ON THE SHEET, a preview of its table as a player will see it. The first type is the DEFAULT, where a line that is no item lands and what a new item starts as; MAKE DEFAULT moves another to the top without changing any item's type. Slots and installs sit side by side. The page reopens on the tab and item you left while the builder is open.
- **The builder's tour and HELP know Phase 7.** The first-time tour now stops at ITEMS, NEW CHARACTER and LEVELS too (twelve steps). HELP's pages explain what Phase 7 added: ranks on STATS & RULES; increases, AT LEAST and STOPS AT, what an option gives, hit dice and rolled lists on CHOICES; installs on ITEMS; how each stats step is set, kits, money, FILL IT IN and uploads on NEW CHARACTER; and LEVEL_UP.EXE, max health, SPEND XP and IMPROVE BY USE on LEVELS. The rail's short descriptions of STATS & RULES, ITEMS and LEVELS say what is on them now.
- A roll's sum reads plainly in the dice history. One die: `3 + 13 = 16`, not `3 = 3 + 13 = 16`. Several: `(4, 2) | 6 + 13 = 19`. A die rolled and not kept says `dropped`, one that isn't a success `miss`. The final total is in bold.
- The GM's LEVEL_DOWN on a character whose classes are all at level 1 now takes the most recent class off, where it said "Already level 1" (7d7d). Picks made under its features are kept, waiting, and count again if the class comes back. That level's health and any increase it unlocked go with it. A class with more than one level still goes down first, as before, and a character's only class stays at level 1.
- **A roll on a list's table now locks in what it lands on.** ROLL FOR IT used to mark a result for the player to TAKE. Now the roll picks it, and the player can't roll again, drop it or pick another. They ask the GM, who can CLEAR THE ROLL for them to roll again, ROLL AGAIN for them, or clear it and pick one by hand, which locks it too. Every roll stays in the log. PLAYERS PICK still decides whether a list is picked by hand, by hand or roll, or by roll only, and on BY HAND OR ROLL a player who wants to choose simply picks without rolling. One the character doesn't meet stays marked until they meet it or the GM steps in.
- **ROLL FOR IT shows its table:** a list you can roll on now shows the dice over its options and each option's range beside it, so PICK A BACKGROUND (d6) reads 1-3 DOCKHAND, 4-6 SCRIBE, and a player can see what a roll should give. What came up is picked out on the table. A player who can't roll on that list doesn't get the table; the GM always does.
- **What's left to pick on a sheet (System Builder):** the options of a list now sit one to a line under PICK A CLASS, each with what it needs beside it, instead of running together in a row after + CLASS, where a requirement could read as the next option's. An option that can't be picked yet is also easier to read.
- The character sheet lists CHARACTER first and still opens on STATS. A built sheet can name the tab it opens on; renaming that tab in the builder keeps it, removing it opens on the first.
- On a sheet's CHOICES, each list (CLASSES, FEATS) folds away on its own, saying how many are picked.
- The HEALTH box shows its name alone, with CURRENT and MAX each under its number. Temporary HP is added to the current, in the warning color, and a bonus to the maximum (like Tough) colors it and names itself on hover.
- A built system's automatic character sheet has a CHARACTER tab beside STATS: the name, concept, description and the picks (classes, feats) are there, and STATS keeps the numbers, health and RESTS. A customized sheet keeps its own layout.
- **The GAME tab's RESTS and BANK are folders.** A custom game's RESTS moved out of TTRPG_SYSTEM,
  which is for setting the game up, into a folder of its own on the GAME tab, with OPEN SPENDING at
  its top when the GM has the say over recovery dice. The bank's CURRENCY_ICON, PAY_PLAYERS and
  sounds are a folder too, with a line under it before GIVE_ITEM and what the GM hands out. Each
  folder starts open and stays open or shut as the GM leaves it, in that browser. Folder buttons
  have a solid border, TTRPG_SYSTEM's too, where the buttons inside are dashed.
- **A rest that rolls no dice no longer pops the dice tray.** When the GM called a rest, every
  character's line opened the dice tray for that player, and flashed it for everyone else, even when
  the rest rolled nothing and the tray had only an empty board to show. Now only a rest that rolls
  dice opens the tray and throws them. One that rolls none still puts its line in the dice log, so
  everyone can see what it did, and the stream overlay leaves it out.
- **The same switch at the table.** The dice tray's ANIMATION, the choices a roll asks about before
  it is rolled (ADVANTAGE, PUSH and the like), and TRY ON THE MAP on a house rule in the builder's
  graph now use the one switch the builder has: a pill whose knob slides across and lights up when
  on, the words beside it part of it. A choice that can't be paid stays red and can't be switched.
- **One switch across the builder, easy to see.** Switches like LEVELLED and MORE THAN ONCE on
  CHOICES were plain words with a small circle in front, easy to miss as something to click. Every
  switch in the builder is now the same pill with a knob that slides across and lights up when on:
  CHOICES (MORE THAN ONCE, LEVELLED, HAS USES), PARTS and its shop buildings and catalogues,
  CONDITIONS, RESTS, TRY IT's house rules, and every switch on ROLLS and TEST ROLL. The words beside
  a switch are part of it, so clicking them flips it too. Its colors follow the theme.
- **The builder's tour and HELP catch up.** The map view from Phase 5 was nowhere in them: HELP
  now has THE MAP, how to use GRAPH (adding with + ADD or A, wiring by dragging a dot, CUT, the
  diamonds on wires, notes, map groups and LINE UP, UNDO and REDO, the PROBLEMS corner, hover and
  TRY ON THE MAP), and STATS & RULES' tour step and topic point to it. The tour has a ninth step,
  CHOICES, and GETTING STARTED names it on the way down the rail. CONDITIONS says a condition on
  every roll now changes the system's own rolls, named in the log.
- **The builder's FEATURES page is now PARTS (7a2a).** It turns parts of the app on and off (the
  bank, shops, vehicles), and the plan already called them parts. "Features" now means only what a
  class or other pick gives a character, which the CHOICES page brings next. The rail, the page,
  HELP, the tour, HOUSE RULES' list of what waits on a rule, WORDS' "off in PARTS" and PUBLISH's
  preview all say PARTS. Nothing moves and nothing is lost: the page and its settings are as they
  were.
- **Each game system has its own bank.** A character's money now belongs to the game it was
  earned in: starting a new campaign on another system opens fresh accounts, and switching
  back finds the old money exactly where it was. On the first start after updating, every
  player's current balance, debt and bonuses are copied into each system they have a
  character in, so nothing looks different in any existing game. A full copy of the
  database is saved beside it first (when the disk has room), and the old bank records are
  kept untouched.

- **Each game system keeps its own token health.** A token's HP, armor and injuries now belong
  to the game being played: switching systems puts one game's values away and brings the
  other's back, and a character who has never been in that game starts fresh. On the first
  start after updating, every token's current values are saved for each system it could be
  shown in, so switching looks exactly as it does today for anyone with a character there.

- **The game system picker is a searchable list.** The row of system buttons in the admin
  panel's GAME tab is now one dropdown: the built-in systems first, then any the GM has made,
  with a search box and arrow keys. Choosing a different system now asks first, since it
  changes the game for everyone online.

- **The heart monitor's beat follows how hurt someone is.** Its color always changed as a
  character was hurt; now its rhythm does too. It stays steady over half health, beats twice as
  fast at half or less, and turns fast, uneven and weak at a quarter or less, before the
  flatline. It still shows no numbers, in the HEALTH folder and on the stream overlay alike. With
  reduced motion turned on in the system settings, the trace holds still but keeps its shape.

### Fixed

- **IMPORT.EXE follows your theme.** Its paste box, its Companion code box and its "type in yourself"
  line stayed Classic green (and blue) in every theme; they take the theme's colors now.
- **No more "undefined" Encumbrance.** A GM's uploaded armor or gear with no Encumbrance column
  landed in the inventory with an Enc of "undefined"; it now lands blank, as the rest do.
- **CWN's LONG_REST recovers System Strain again.** Since an earlier change to how table-wide
  resets write, it had been writing Shadowrun's Edge onto CWN sheets instead, so strain never went
  down. It now takes 1 System Strain off every CWN sheet that has some, as it always meant to, and
  has a test.
- **No IMPORT button in a Generic game.** Generic has no PDF importer, so the character and NPC
  sheets' IMPORT button always failed there. It's now offered only in Cities Without Number,
  Cyberpunk RED and Shadowrun, the systems that can import.

- **A catalogue file with more than one section saves.** Saving a file with, say, both a
  `[weapons]` and a `[gear]` section reported a failure after saving only the first section.
  Every section is now saved together, and if one can't be saved, none are and the earlier
  catalogues stay as they were.

### Security

- **Libraries brought up to date.** 47 of the 48 with a known security warning are fixed, among them ones that could have let someone slow down or stop the server with a crafted upload or connection. The one left only unpacks the database's own source during an install, never anything a player sends; its fix breaks installs that have to compile the database.
- **Temporary passwords that can't be guessed.** RESET in the GM's player list now makes the
  temporary password from the server's secure random source. It came from the browser-grade random
  numbers, which can be worked out from others made around the same time. It is still eight
  characters, now without the ones easy to mix up when read out (0 and O, 1, I and L).
- **Only you can change your own token.** Anyone, signed in or not, could change any player's
  token with a request of their own: knock another player's HP to 0, mark their injuries, move
  their token or even make it someone else's. The GM and granted editors still change any token;
  a player now changes only their own, and the windows send the player's login so the server can
  tell. Under Secure Mode a request that says who nobody is is refused. Without Secure Mode there
  are no accounts, so player tokens stay changeable as before. Enemies and NPCs were never open to
  players.

- **Players can no longer use the GM's tools.** A player's own login worked as a key to the GM's
  side of the server: with the right request, a signed-in player could delete buildings, edit the
  map, read GM notes, approve accounts, reset passwords, set anyone's bank balance, give themselves
  editor rights, or post in chat as anyone. Only the GM, and players the GM has granted editing
  rights, can now do those things. Nothing a player normally does changes: their sheet, portrait,
  chat, shops and bank all work as before, and granting, revoking and giving back editor rights
  work as before.

- **Editor rights go only to the player receiving them.** Granting editor rights, or approving an
  edit request, used to send the new editor's key to every connected player, and any of them
  could copy it. It now reaches only the player being promoted. Approving, denying and ending an
  edit request were also open to anyone: a player could approve their own request. Those buttons
  now work only for the GM and granted editors, as they appear in the admin panel.

### Under the hood

- **Ready for outside contributors.** A contributing guide, a security page and a code of conduct. Changes go into `dev`, and every package names the project's license, AGPL-3.0.
- **A release starts only from the project's own `main`.** A pull request from a fork's `main` could start one once its tests passed. The workflows' tokens now only read.
- **The browser journeys wait for their GM.** The test server answers before a new database is ready, so the first sign-in of a run could come back "Invalid credentials". The run now starts once the GM can sign in.
- **A building remembers which kind it is.** CORPO, MARKETS and the other PREMADE STRUCTURES are now saved with a building when it is placed or generated, and stay when it is renamed. Nothing shows it yet: it is for the traffic, which will be busier near some kinds than others.
- **Bridges can hold what buildings hold (server half).** A bridge now has room for a name, a description,
  who's there, a photo, the ★ and ! marks, a chosen style, tower height and sidewalk, and the GM's private notes. The GM and players with
  editing rights can change them. Notes and photos are the GM's alone, and notes are never sent to players. UNDO and
  saved maps bring all of it back. The window to use it in comes next.
- City Gen 2.0's streets are drawn with the new road outline (`joinedStreets.ts`), and the outline is about a quarter faster in a usual city and over a third faster in the largest. The map no longer rebuilds its streets on every token move: the same roads and bridges, asked for again, are kept as they are.
- **Browser journeys for the city editor and the generator.** One draws roads and an overpass on the map with the mouse and takes them away again. The other makes a METROPOLIS city from a seed as a GM does, with a player watching: made again the same, undone, saved and loaded.
- **City Gen 2.0: new streets are saved with a mark.** It tells the map which roads are 2.0's, so a later piece can draw their junctions in one outline while every older city and hand-drawn road keeps
  its look. It is kept through saving and loading a map and through undo. Saved roads and water now come back with every column, as buildings do.
- **City Gen 2.0: one outline for every road junction.** New pure code works out the curbs and sidewalks of a whole street
  plan at once, with any number of roads meeting at any angle. Nothing draws with it yet: the map uses it from a later piece.
- The full builder journey now takes in Phase 9: magic, kinds of action and stress built from scratch, then a player casting and adding a stress. Every example file was made from each built-in game, starter and the test system, and read back without a mistake.
- The browser journeys run on CI in twelve parts instead of eight, about 6.5 minutes each: with more journeys, the slowest part had passed 10 minutes in eight runs running. A new push to a pull request now stops the run before it.
- **Up to 20 characters per player in each game, underneath.** The one being played stays where it always was; the rest are put
  away with their health, armor, conditions and money, and come back exactly as they were. A switch happens whole or not at all,
  and anything meant for a character put away never reaches the next one. New versions and WHAT CHANGES cover those put away
  too. The windows to use it come next.
- The test that checks what frontend tests may load from the server reads each file once: 0.4 s instead of nearly 5, which was its limit.
- Grouped V2 district, block, building, campus, alley, parking and reporting logic under cityGen/v2. Shared geometry, architecture models and legacy lot subdivision remain available to existing callers.
- City Gen 2.0 keeps the METROPOLIS preset, corridor and flyover planners together under v2. Existing layout imports continue to work.
- Added an opt-in city generation benchmark for planning, placement, uploading, browser responsiveness and building rendering on isolated maps.
- Verified shared parking generation with a second preset that favors compact garages. Existing layout defaults and saved parking choices stay unchanged.
- Shared parking planning now coordinates street lots, alley bays and optional garage reservations. The planner checks all 15 approved garage footprints and their entrances. Existing cities and Garage Court keep their current behavior.
- Moved West Deck into a reusable garage catalog. Garage Court keeps its existing footprint, ramps and rooftop parking.
City layouts share a street planner for shorelines, bridges and roundabouts. Existing layouts keep their seed behavior. New presets can use independent random streams for each step.
- A test compares what the builder lets an item say with the card a line opens by its ✎, so a setting added to one can't be forgotten on the other.
- **A spell rolls with its caster's class, on the server (9d6e1b2):** a spell set to roll to hit with its class rolls the SPELL HIT of the caster's class whose list has it (the higher where two do; any class of theirs where none does; plain 1d20 marked NO CASTING CLASS with none), adding its modifier, and the roll history names the class: "HIT (MAGE)". A spell whose DC comes from its class or its own formula says the number on its SAVE line: "SAVE: MIGHT · DC 13".
- **Where a spell's hit and DC come from, on the server (9d6e1b1):** a spell can roll to hit with its caster's class's SPELL HIT (plus a modifier the GM adds), with its own HIT, or not at all; and its save's DC can be the class's SAVE DC (plus a modifier) or its own formula. A spell said nothing is as before. Checked, read from and written to ITEMS files (rolls to hit, hit modifier, dc, dc modifier, own dc), and carried in the system file.
- **A class's SPELL HIT and SAVE DC, on the server (9d6e1a):** a casting pool can say what its class's spells roll to hit (dice, like 1d20 + @int_mod + @prof, checked against the system's names) and what their saves are against (8 + @int_mod + @prof), worked out on each character and carried in the system file. Spells use them, the builder sets them and the sheet shows them in the next pieces.
- **USE for a spell's materials, on the server (9d6d3a):** a spell can remember USE, ticked on its CAST line (the sheet's box comes next). With it ticked, a cast takes off the gear what the spell USES, in the same step as paying its slot: each item only when enough is carried, from the carried lines in order, a line at none removed. One short is left alone and the cast still goes, the GM's roll history saying WITHOUT; taken, it says "USED 1 SULFUR PINCH (HAS 2 → 1)".
- **Material components, on the server (9d6d1):** a new column kind, ITEMS NEEDED, for the items a spell (or anything) needs, each with how many and whether casting uses them. Checked against the game's items, read from and written to ITEMS files ("Sulfur Pinch x1 used; Chalk x2"), and carried in the system file. A cast never stops for them and nothing is taken off: the GM's roll history alone says what was missing or what the cast used. The builder gets the picker next.
- **A save spell at a target, on the server (9d6c3a):** a spell's DAMAGE sent aimed after a CAST with no HIT uses the caster's waiting attack, so it reaches the target. A hit with a SAVE waits for the GM even in a game that applies damage at once, kept with what HALF would take (each damage type halved, then the target's resistances). The GM's HALF takes that; DISMISS on it says SAVED: NONE. The buttons come next.
- **A spell's details when cast, on the server (9d6a2):** CAST says how many levels above its own a spell was paid, and the DAMAGE rolled after adds its PER LEVEL ABOVE dice that many times (1d8 at two levels higher is +2d8). The roll history's cast line names its RITUAL / CONCENTRATION marks and its SAVE's words, so a player can work out the DC. Nothing stops a cast. The sheet uses it once the builder can set them.
- **Two new column kinds for spells, on the server (9d6a1):** PER LEVEL ABOVE, dice a spell adds for each level it is cast above its own, only on a type of spells; and MARK, on or off on each item, for tags like RITUAL and CONCENTRATION. Checked, read from ITEMS files (yes or no) and shop catalogues, written in ITEMS downloads, and carried in the system file. The builder gets them next.
- **Classes that know their whole spell list** on the server (9d4b3a): LEARNS SPELLS may give THE WHOLE LIST instead of a number, every spell on its class's list within its levels written into the book on each save, the next level's as they open; and ALWAYS PREPARED, its spells ready without preparing and outside the slot's count. A list such as a Priest's domains may be set so a spell's CLASSES can name its options, giving a subclass spells of its own. The sheet comes next (9d4b3b), then the builder's settings (9d4c).
- **Changing spells at LEVEL UP** on the server (9d4b2a): LEARNS SPELLS gains CHANGE AT LEVEL UP, any (unsaid, the GM judging), none, or up to a number. LEVEL UP's FINISH takes each feature's whole list of spells as it should stand, gives up and learns to match, held to that limit for a player and never past the count, and the window's place keeps it. While a level-up is open the sheet is told what each feature teaches at the new level. The ticked list and its confirm in LEVEL_UP.EXE come next (9d4b2b).
- **LEARNS SPELLS** on the server (9d4a): a feature can teach a number of spells from its class's list (or classes it names, or any), between spell levels, the highest a formula such as `ceil(@mage_level / 2)`. On an improvement too, each of its levels teaching its own count (2 more spells at each Mage level). A spell learned is written into the character's book as a line of their gear and kept by the feature that taught it; the GM can teach past the lists and levels, never past the count, and take one back, as can a player while making their character. Carried in the system file, kept by a CHOICES file. Nothing to see yet: the picker at creation and LEVEL UP comes next (9d4b), then the builder's setting (9d4c).
- **Two browser journeys steadier on CI.** TRY IT's dice journey waits for a tray line as long as the others do (its dice stop first, up to 4.8 s, then the request), where 5 s was too little on CI. sheet-new-character-gm closes its players' windows after each test: two left signed in had their sheets made in the next test's game, so sheet-rest-on-sheet's long rest counted three characters, not one. A new check fails any journey that opens a window and doesn't close it.
- **CAST, on the server (9d3a3; approved mockups magic-pools and spells-at-the-table).** A cantrip costs nothing. Any other spell is paid from the pool the caster picks: a slot of its level or higher, PACT MAGIC's slot when its level is high enough, or its COST in points. A player casts what is ready or prepared; the GM can cast any spell in the book. The log says who cast what and how it was paid, e.g. "Wren cast MAGIC MISSILE · SPELL SLOTS at 1st level". The CAST button comes with the sheet in 9d3c.
- **Spells prepared, on the server (9d3a2; approved mockup spells-at-the-table).** A spell is never worn: PREPARE takes one of its type's slots (PREPARED) and UNPREPARE frees it. Past the count, only the GM can prepare one. A cantrip is always ready, and so is a spell known through a class that doesn't prepare (a Warlock's Hex). The sheet is told which spells are ready, prepared or waiting in the book. The buttons come with the sheet in 9d3c.
- **Spells, on the server (9d3a; approved mockup spells-at-the-table).** An item type can be a type of spells: CAST FROM THE CASTING POOLS, and PREPARED IN one of the system's slots. A new kind of column, CLASSES, holds several of the game's classes. A casting pool can say THIS CLASS PREPARES. All of it is checked, read from an ITEMS file (CLASSES by name, with ; between), and carried in the system file. The builder and the table come in the next pieces.
- **Casting pools, spent and refilled (9d1b).** A character's casting pool can now be spent from (a slot at a spell level, or points) and put back by hand, by its player or the GM, as feature uses are. Each rest refills the pools that name it, all back, half back (at least 1) or back by an amount, at every spell level, and its line in the log says so. The GM's REFILL POOLS puts every player's character's pools back. Its button, and the pools on the sheet, come with casting.
- **Casting pools, the rule (9d1a).** A class's feature (or an item's) can now give a casting pool: spell slots by spell level, a few slots all at one level (as a Warlock's Pact Magic), or points (mana), each sized from formulas and with its own refill. The server checks them, carries them in the system file and works out each character's pools; the builder, the sheet and casting come in the next pieces.
- **Browser journeys shared out by time.** CI's eight journey parts were shared out by count, so the slow builder journeys all landed in the first parts (13 minutes against 5 for others). They are now shared by how long each journey takes on CI, about 7.8 minutes a part, with the times kept in e2e/durations.json and refreshed from CI's own timing files.
- **The browser journeys keep their uploads to themselves.** Every upload now goes under one folder, backend/uploads or UPLOADS_DIR, and the journeys' servers use a folder of each run's own, so a test run no longer leaves battle maps, portraits or tracks in a developer's uploads.
- **Journeys for custom dice and the radio library.** Two new browser journeys: the GM makes, changes and deletes a die a player rolls; and the GM's music library, from a folder to an upload, played for a listening player, and deleted.
- **The music tests no longer fill the uploads folder.** Every run of the radio's tests left its uploaded test tracks in the server's real music folder; they now use a folder of their own, removed after. Deleting a music folder also counts what it deleted once each. The signs' fonts have tests of their own.
- **The builder's own long journey fights.** The browser journey that builds a whole system through the builder now goes through Phase 8 too: a weapon with typed damage, a condition with a number, APPLY DAMAGE, death saves and an NPC tier, then a fight on TRY IT where the character's roll hits the NPC, its damage comes off, and the NPC hits back until the character is down and dying.
- **The builder's lint cleared.** BuilderScreen's 28 lint errors, from reading the autosave straight off a React ref while drawing the page, gone: the save line, PROBLEMS and the SAVE and PUBLISH buttons now draw from a copy the autosave updates whenever it changes. Nothing looks or works differently.
- **TRY IT's sheet rolls, on the server (8t1b).** The try route now rolls as the table does: a stat's ROLL with its changes, luck set aside and the character's conditions at their numbers (what a change cost and the luck spent come off the sheet, and IMPROVE BY USE marks a success), and a gear line's DAMAGE or DICE. The roll's working moved out of the socket into one module both use, so a roll tried in TRY IT is the roll made at the table.
- **TRY IT's sheet, on the server (8t1a).** A route that does one thing the players' sheet does (picks and ROLL FOR IT, LEVEL UP with the draft's improvements, wearing, attuning and installing, FIRE and RELOAD, spending XP, IMPROVE BY USE's marks) to a made-up character on the draft, by the same rules the table runs, as the player or as the GM, and saves nothing. A roll comes back as the dice tray hears it. TRY IT starts using it in 8t2.
- **Improvements, made once (8L1).** The server's half of improvements: an Ability Score Improvement, boosts or a talent made once on LEVELS and placed at a class's levels, or by character level for everyone, each time it comes spent or picked on its own. The builder's page for them comes next.
- **Conditions with a number, read as @value (8d1b3).** A condition's modifiers may read its number as @value (SPEED −5 × @value), and on a condition with a number ALL ROLLS may be a formula too (−2 × @value), added to every roll at the token's number.
- **Conditions with a number, lowered (8d1b2).** A number goes down by its LOWERED BY at a rest it names (or one that counts as it, once), shown in the rest's line as "Exhaustion 3 → 2", and at the end of the bearer's turn, said in the log. It comes off when its number reaches 0.
- **Conditions with a number, on a token (8d1b1).** A token keeps a condition's number; it goes on at its PUT ON AT, may be changed (0 takes it off), and got again adds or keeps the higher, never past the most. Reaching the most puts on what AT THE MOST names (DEAD at Exhaustion 6), or says its words. Stabilize's condition and encumbrance bands put one on the same way.
- **Conditions with a number, the rule (8d1a).** A condition may have a NUMBER: put on at, the most, getting it again adds or keeps the higher, what happens at the most (another condition put on, or words), lowered by a rest or at the end of the bearer's turn, and words at each number; it ends when its number reaches 0. Checked by the server and carried in the system file; the builder's part and the table come next.
- Luck on the server (8c5a; approved mockup docs/mockups/rule-library.html, the LUCK card): a system's `luck` section says what it is called (LUCK, EDGE), the most a character has (a number or a formula of their own, as @luck), whether each point adds +1 or a die, whether it works on every roll or only some, and which rests refill it. A character's points left are kept on their sheet. A roll from the sheet can spend some (the log says "+ 2 LUCK" or "1 EDGE") and they come off; asking for more than is left, or on a roll luck isn't on, rolls nothing. A rest it names refills it, and the GM's REFILL LUCK puts every player's character back to their most. Checked like the rest of a file, carried beside the definition in the system file and its .zip. Nothing to press yet (8c5b, 8c6).
- Stabilize on the server (8c4a; approved mockup docs/mockups/rule-library.html, section 3): a game's dying rule can say how someone else brings a character back, `dying.stabilize`: the field the helper rolls (one of its rolls, from the helper's own sheet with their own conditions), what it must beat (a number or formula, `@turns` how long the character has been down), STABLE at 0 or BACK WITH 1 HP, a condition put on after (FRAIL), and dead at once if they go down again with it on. A player stabilizes as their own character, never themselves; the GM as any token they pick, or says STABLE or DEAD by hand. The roll is said to everyone ("ASH stabilizes KES · Heal [9 + 5 = 14] vs 10 · STABLE"). The builder's card keeps a STABILIZE it doesn't draw yet. Nothing to press until the token's HEALTH window offers it (8c4b).
- The death save on the server (8c1b2): a token down under its game's dying rule can be given a DEATH SAVE by its player or the GM (an NPC's by the GM alone), rolled on the server with the character's own numbers and said with its die to the player and the GM ("Kes: KES · DEATH SAVE 1d20 [14 = 14] · 10 OR MORE · SUCCESS · 1 OF 3 SAVES · 0 OF 3 FAILS"). In a fight it waits for their turn, which the tracker's NEXT lights ("KES IS DYING: DEATH SAVE"), though the GM's needn't wait; out of a fight each save is a turn. A natural that brings them back heals 1 HP, as HEAL does. TURNS LEFT runs down at each of their turns in a fight, and by the GM's A TURN GOES BY out of one, to DEAD. Nothing to press yet (8c3).
- Dying kept on the token (8c1b1): when a game made in the builder has its `dying` rule on, every change to a token's health (the HEALTH folder's DAMAGE and HEAL under any health model, a hit taken off under AUTO, APPLY or SEND TO, a condition's EACH TURN, a recovery die, a rest) now works out whether the character went down, was hurt while down (counting a failure, or dead, as HURT WHILE DOWN says) or came back up, and keeps it on the token, every copy of a player's alike and per game system like its health. The map tells anyone but the token's player and the GM only the word, not the count. Each line ("KES · DYING", "KES · BACK UP") goes to the player and the GM alone, an NPC's to the GM alone, live and in the dice history. Players' characters always go down; friendly and enemy NPCs as WHO GOES DOWN says. Nothing draws it yet (8c3).
- Dying's rules (8c1a; approved mockup docs/mockups/rule-library.html, 2026-11-26): a system's `dying` section says what happens when a character's health runs out, in one of four ways: SAVES COUNTED (successes to be stable, failures to be dead, as D&D 5e), ONE FAIL IS DEATH (a save every turn, harder each time, as Cyberpunk RED), TURNS LEFT (dead after so many, as Cities Without Number) or NO ROLL. It has the sheet's word, the save's dice AT LEAST or UNDER a number or formula, what a natural does (back with 1 HP, stable, two failures, dead), HURT WHILE DOWN (nothing more, a failure, dead), and WHO GOES DOWN: players' characters always, friendly NPCs and enemy NPCs each as the GM ticks, both off to start. It is checked as strictly as the rest of a file, carried beside the definition in the system file and its .zip, and named in a new version's changes. The pure rules work out a death save, a turn going by, a hit while down and a heal back up; nothing at the table uses them yet (8c1b).
- SEND TO's server half (8b7a): a damage roll that reached no target through the map's attack (a gear DAMAGE, or a plain sheet roll's total that isn't a lone d20, a roll against a number, symbols or a count) is kept with its line in the log, and the GM's copy of the line, live and in the history, says it may be sent and where it went. The GM's `sendRoll` sends it on to tokens, each FULL or HALF (each part halved before its resistances, rounded down), each taken as the table applies damage (under CONFIRM it waits on the target's HEALTH), each token once per roll, each said in the log as "SENT BY GM · Fireball (from MIRA) → GOBLIN B · SAVED: HALF · TAKES 14 OF 28", players reading an NPC's as HIT TOTALS ON NPCS allows. `sendRollPreview` gives the picker what each would take. The tray's SEND TO comes in 8b7b.
- **Waiting hits on the server.** Hits kept under CONFIRM are stored until someone applies or dismisses them, through reloads and disconnects, and go when their token is deleted. The GM may APPLY, DISMISS or APPLY ALL (oldest first) on any token, a player on their own character and the NPCs they control, each said in the dice log ("APPLIED BY GM · BOG GHOUL TAKES 7 OF 10 (from KES · Flame Tongue)", "DISMISSED BY MIRA · Claws on MIRA"), players reading an NPC's numbers only where HIT TOTALS ON NPCS allows. Pressing APPLY twice at once takes it once.
- **What a hit does, on the server (8b5a).** A game made in the builder can now say what RESIST, IMMUNE and VULNERABLE do to a hit's number: HALF (rounded down), NONE, DOUBLE or WORDS ONLY, starting as HALF, NONE and DOUBLE. It can also say whether resistances are worked out at all, and whether a hit is taken off at once (AUTO), waits to be applied (CONFIRM) or is only logged (OFF), CONFIRM to start. A table can overrule the last two. Each part of a hit is resisted on its own, so a Flame Tongue halves only its fire. The builder and GAME tab settings, and hits reaching their target, come next.
- **REVEAL, on the server (8b4a).** An NPC's resistances stay hidden from players until the GM reveals them, type by type or ALL, kept on the NPC's sheet so every token using it shows the same. A player looking at an NPC sees only what's revealed, how each works and never where it comes from; another player's character shows its resistances openly. The rows that show it, and the GM's REVEAL buttons, come next.
- **What a character resists, ready for the HEALTH window (8b3c2a).** The server now answers what a token's character resists, is immune to or is vulnerable to, worked out from its sheet and the token's conditions, each with where it comes from, and what the one asking may add. It answers the GM, and a player for their own character or an NPC given them. The rows that show it come next.
- **Resistances by hand, on the server (8b3c1).** Resistances added by hand are kept on the character's sheet, so the same list shows wherever it is set: the token's HEALTH window or the sheet. Tokens sharing one NPC sheet share them. The GM adds them to anyone; a player adds RESIST and IMMUNE to their own character or an NPC the GM gave them, as with conditions, and changes only the ones they added. Vulnerabilities are the GM's alone. Each is checked against the game's damage types, kept with who added it, and counted with the ones features, items and conditions give. The HEALTH rows to set them come next.
- **Resistances, worked out on the server (8b3a).** A feature (so also an item, worn or installed) and a condition can carry RESIST, IMMUNE or VULNERABLE to one of the game's damage types, or to ALL. The server works out what a character has while each counts: two for one type never stack (IMMUNE beats either, RESIST and VULNERABLE cancel). The CHOICES and ITEMS imports keep them and say so, and the system's file carries them. The builder's rows come next, then the HEALTH page shows them.
- **Damage types on the server.** A custom system now keeps damage types: 17 to start (the usual games' FIRE to SLASHING, and PHYSICAL, ENERGY, KINETIC and EMP switched off for tables that use them), renamed, switched off or added to, up to 40, each with a drawn icon, an upload or a drawing from the pad, and what RESIST, IMMUNE and VULNERABLE mean in words. They travel in the system's file and its zip with their pictures. The builder's DAMAGE TYPES page comes next.
- **The 16 x 16 drawing pad is shared.** The pad the DICE tab draws a symbol on, its drawing helpers and the server's check of a drawing now live in modules of their own, with one component showing a picture of any kind (a drawn icon, an upload or a drawing). The dice look and work as before; the damage types' icons will use the same pad next.
- **The server can place what a checkout buys.** Asked to, a checkout puts what was bought on the buyer's sheet itself, in the same step as taking the money, in the game that took it, and refuses before charging when it won't fit (a full weapon rack). The shop window starts asking in the next update; until then it places purchases as before.
- **A browser journey across two games.** One player and one building walked through two custom games and switched back and forth, checking each game's character, gear, money and shop are as that game left them. It found that something bought just as the GM switches games can land on the other game's sheet; placing purchases on the server will close that.
- **The browser journeys' times on CI, and a hang caught sooner.** Each of the eight parts now lists its slowest ten tests on the run's summary page and keeps every test's time for 30 days, so the parts can later be shared out by time rather than by count. A frozen part now fails at 16 to 18 minutes rather than sitting for up to 30, and the frontend server no longer logs a harmless error with a stack trace every time a browser window closes.
- **What a shop buys, on the server.** Each kind of shop, the app's and a game's own, can buy WHAT IT SELLS (as every shop always has) or ANYTHING: a Fence or a pawn shop takes every priced thing at its building's buyback rate, and the shop window's SELL list offers it all. Carried by the system file. The builder's BUYS setting comes with the game's own shops on FEATURES.
- **A game's own kinds of shop, on the server.** A system can now make shops of its own (an Apothecary, a Fence), each with a name and on or off, carried by the system file. An item type's SOLD AT can tick them, a building can be one, and it sells the types that tick it at their prices. Off, or in a game that doesn't make it, a building set to it is no shop. The builder's SOLD AT, + NEW SHOP and the BUILDING TYPE list come next.
- **PLAYERS CHANGE GEAR, on the server.** A table setting (on to start) for systems with their own item types: switched off, the server keeps every column of a player's gear lines as it was saved, and a thing a player adds comes without column values, while their names, counts and where they carry things still change. The GM can always change them. The GAME tab's switch and the sheet's side come next.
- **Who changed a gear line from its item, and when.** When a line named like one of a system's items is given a value of its own in a column (the Cutlass made 2d8), the server now notes who changed it and when: the player from their sheet, or the GM on a player's or an NPC's. It is worked out from what was saved before, never taken from the sheet, kept while the value stays, and dropped when it is put back to the item's. The sheet shows this as UNIQUE next.
- **A stress test for the shops.** 200 items and a 1500-line catalogue, saved, sent to players, bought from with a 100-line cart and sold to with 300 lines at once, each within a time limit; and a 1000-line shelf opened, filtered and sorted in a real browser.
- **Condition rolls asked of the player, or the GM for an NPC, on the server (8a9a2).** A condition's EACH TURN set to be rolled by the player is now asked of them when it fires (and of the GM for an NPC), said in the dice log, and kept until rolled, even across a reload. Rolled, it does what the table's roll would and the log says who rolled it ("rolled by KES", "rolled by the GM"). Only that player or the GM may roll a player's, and only the GM an NPC's; two clicks roll it once. An ask goes when its condition comes off, when a newer turn asks again, or when the fight ends. Where a token is in two fights, the log names the scene. The ROLL buttons on the sheet and the tracker come with 8a9c.
- **Conditions on initiative turns, on the server (8a9a).** A condition can now do up to three things on initiative turns: at the start or end of its turn, or of the round, it rolls DAMAGE, HEAL, a save that takes it off (ROLL TO END), or a roll for the log. Damage and healing change the token's HP on their own unless the GM chooses to apply them by hand, and every roll is a line in the dice log saying whose, what, when, who rolled it and what it did. A condition can also end AT THE END OF ITS NEXT TURN. NEXT fires them in the agreed order (the turn ending, the round ending, the countdown, the round starting, the next turn starting), a new BEGIN starts round 1, and the table can switch them off. The builder's boxes, the tracker's BEGIN button, the GAME tab's switch and asking a player to roll come in the next pieces.
- **What is worn, added up by column (8a5b).** Formulas can read what a character's worn items have in a NUMBER column of their type, added together: @armor_defense is the DEFENSE of everything worn of type ARMOR, so AC can be 10 + @armor_defense + @agi_mod and follow the armor as it goes on and off. Each worn item counts once, as its line has it; a line made by hand is never worn.
- **Encumbrance on the server (8a5a).** A system can count what each character carries by a column of its item types (WEIGHT, or SLOTS), one of each times how many, over what is readied or stowed: a stashed line isn't on them, and an installed item weighs only where its install says WEIGHS WHILE INSTALLED. CAN CARRY is a formula like any other, and formulas read @carried and @capacity, so a system can build its own consequence. Bands such as LIGHT, ENCUMBERED and OVERLOADED are words at a share of CAN CARRY, each one the GM's to name and place. Shown, never enforced. The builder's panel and CARRYING on the sheet come next.
- **A gear line's COUNT on the server (8a4a).** A COUNT column (ammo, charges) is spent one at a time by the button its column names, filled by RELOAD from a carried line of an item the column names, taking from that line's quantity (and asking which when several are carried), and filled again by a rest the column names or one that counts as it, said in the rest's line. The FIRE and RELOAD buttons on the sheet come next.
- **Browser journeys in eight parts on CI, not five.** The parts are shared out by count in file order, so the first ones, holding the long builder journeys, still took 13 and 18 minutes while the rest took 7 to 10. Eight shorter parts finish sooner.
- **Faster browser journeys on CI.** Every journey used to sit through the app's five-second boot sequence in each fresh tab it opened, and load the frontend as some 390 separate files from the dev server. The sign-in helpers now start a tab as one that has already booted, and CI serves the frontend built once. A sample file went from 49 to 17 seconds.
- **The character sheet now knows its own token (8s3a).** Each sheet carries the player's token, its HP, conditions and injuries, ready for the vitals strip coming next, and an open sheet reloads when that token's conditions or injuries change. A condition's rounds left stay the GM's, as on the map.
- **Uploading items, the server's half (8aL3a).** A file of items is read against a system: a section per item type headed by its own columns, then what an item needs, its cost and words, and the items' features. Items are matched by name and updated or added, never deleted; a row with a mistake is skipped and said by its line. The ITEMS tab's IMPORT and its downloads come next.
- **Item types, on the server (8a1).** A system can make types of items, WEAPONS or ARMOR, each with its own columns: a number with a unit, words, damage, dice, a count a button spends (refilled by a rest, or reloaded from other items) and a pick of words. Each item names its type and fills its columns; a system that makes none has GEAR, with WEIGHT and PRICE. All of it is checked, shown to the sheet and carried by the system file; the builder and the sheet draw it from 8a2 and 8a3. The ITEMS page now keeps whatever else the items part holds when a slot, an install or an item changes.
- **The whole-builder browser journey covers Phase 7.** The journey that builds a system through the builder's screens and plays it now also makes a levelled class list with a feature's bonus and turns XP levels on; at the table the player picks the class, its bonus reaches their roll, the GM awards XP, and the player levels up.
- **IMPROVE BY USE on the server (7f3a1).** A system whose characters improve by use says which stats do (a group's, or every stat; a stat held as a rank doesn't), what marks one (a successful roll of it, any roll of it, or only by hand), the rest it is rolled at (the end of a session to start), the roll and what it must beat (Call of Cthulhu's d100 over the skill), and what it then adds, up to a most. A roll of such a stat marks it as the system says, and the player or the GM can tick or clear a mark by hand. At that rest, or one that counts as it, each marked stat rolls; over its target it goes up, never past its most or its own highest, the rest's line in the log says so, and the marks clear. The settings are checked, carried in the system file, and named when a new version changes them. Nothing to see yet: the builder section and the sheet's marks come next.
- **SPEND XP, buying, on the server (7f2a2).** A character can buy from the price list with the XP they haven't spent yet. Every purchase goes in a ledger on their sheet: what was bought, what it cost, who bought it and when. A stat goes up a step and an option is picked; a bought pick doesn't use up its list's room, and only the GM can take it away. With PURCHASES WAIT FOR THE GM on, a player's purchase waits, its XP held, until the GM approves it (checked again then) or declines it; the GM's own purchases never wait. The GM can undo any purchase, which takes it back and returns its XP. XP awarded is never lowered, so a level is never lost. Each save tells the sheet the XP unspent and what each next purchase costs. Nothing to see yet: the sheet comes in 7f2c.
- **SPEND XP's price list on the server (7f2a1).** A system that spends XP keeps a list of what XP buys. RAISE A STAT raises one stat of a group, at a cost formula that reads the stat as it is (@old) and as it will be (@new), up to a most; a stat held as a rank goes up a rank at a time, to its top. AN OPTION buys a pick from a list that has no levels, if it isn't already held and its requirement is met. A switch makes purchases wait for the GM. The list is checked, carried in the system file and named when a new version changes it. AWARD XP, the GM's SET TO and an uploaded sheet now give XP in a system that spends it rather than levelling. Nothing to see yet: the builder page and the sheet come next.
- Ranks with names, on the server (7f1a). A system can have lists of named ranks, lowest first, each worth a number or a formula (PROFICIENCY: UNTRAINED 0, TRAINED 2 + @level...), shared by any stats. A stat held as a rank keeps its step, and its value is that rank's worth, so every formula, roll and requirement reading it reads the worth; a bonus or a level-up INCREASE on it moves it a rank. Ranks travel in the system file. The builder's RANKS tab and the sheet's picker come next.
- Installed items, on the server (7e4a). A system's ITEMS can have INSTALLS, like CYBERWARE: each costs against a stat or formula, ADDING TO it up to a limit (Strain up to Might) or TAKING FROM it down to one (Essence down to 0). An item needing one has a cost, fractions allowed. The player or the GM installs it while its line is in the gear; past the limit only the GM can. Its cost counts on that stat as one of its bonuses, never written in, so removing it gives the cost back; its features count while installed; no shop buys an installed line. The builder's fields and the GEAR tab's buttons come next.
- Items at the table, on the server (7e3a). An item is carried while a gear line with its name is readied or stowed. A player can WEAR and TAKE OFF an item freely, and ATTUNE one that needs a slot while it is worn and one is free; the GM can attune past the count, and set one character's own number of a slot. Taken off, an item stays attuned, its slot still used, until it is ENDed. A worn (and, where it needs it, attuned) item's features count as a class feature's do: its bonuses, named on the sheet by the item, has(), and its uses; one on the token's maximum moves the token. The GEAR tab's buttons come next.
- Items in a system, on the server (7e2a). A system can now hold items and slots: each slot is a name and how many each character has (ATTUNED, 3), and each item says what its features need to count (carried, worn, or worn and in a slot) with the same features a class has: bonuses, uses, rolls and roll changes. An item's feature never unlocks at a level, opens a list or gives an increase. Items travel in the system file and its .zip. The ITEMS page in the builder comes next.
- The ways a bonus counts, on the server (7e1a, 7e1b). A feature's modifier can now set a value AT LEAST so high, as well as add to it, and an ADD can say where it STOPS AT, so a feat's +2 and a ring's +2, each stopping at 20, never take a score past 20. Capped bonuses count first, then plain ones, then AT LEAST, so an Amulet of Health's CON 19 or a Belt of Giant Strength's STR 21 still counts. A value already over a cap is never cut back. Each bonus records what it really gave, for the sheet to name what was cut.
- What each level gained can be put right, on the server (7d7b1). The GM can clear a past level's kept health roll, which then counts as that die's average until the player rolls it again (to the dice tray, and kept). The GM can also set any level's die result outright, level 1 included, or send it back to the average (level 1: the full die). An increase the GM clears is the player's to spend again, checked as in LEVEL_UP.EXE. Each level now says how it was kept, and a level kept without a number averages its own class's die. The record on the sheet comes next.
- Ability increases are kept and worked out on the server (7d6b1). Going up a level, each INCREASE the new level unlocks is spent with FINISH: every point, no more than its most on one stat, only on the stats it raises, and none past where they stop. It's kept per feature, added to the stats as a modifier is and named on the stat's badge, and taken off again by LEVEL_DOWN. A whole sheet upload clears it, as the upload's stats already include it. The window to spend it in comes next.
- **`drain` in the backend tests waits for quiet.** The test database now counts the queries it hasn't answered yet, and `drain` waits until none are left, rather than a fixed eight round trips. A shop checkout's chain of queries outran eight under load, which is why some socket tests failed now and then on CI only. The whole backend suite now passes with `TEST_SLOW_DB=1` too.
- **Timing races in the backend tests, swept.** Some socket tests checked a log line, a token or a message the server writes just after the sheet they had waited for, and failed now and then on CI's slower machines. Each now waits for exactly what it checks. `TEST_SLOW_DB=1 npx vitest run` makes every database answer arrive a few milliseconds late, so these show up on your own machine rather than in CI.
- **The browser journeys run in five parts on CI, up from four.** Two runs in a row had a part past 10 minutes on its journeys step, so each part now gets a smaller share. The aim is 10 minutes or less per part, and a part is added when one passes that in two runs in a row.
- **Browser journeys:** a backend test now fails when two journeys use the same system or player name. On CI the tests of a part share a database, so a clash passed as flaky on its retry until a third test used up the retry.
- A Browser Journeys part that hangs on CI now fails after 25 minutes, with its report kept, and the job stops at 30, instead of holding a machine for GitHub's default six hours.
- **Recovery dice and resting, as a system says them (R1a).** The first piece of resting on the
  sheet: a levelled list's option (a class) can have a die, and a system can have recovery dice,
  named as it likes (Hit Dice, Recoveries): how many each character has, what one heals, the rests
  they're spent at, and what each rest gives back. It can also say whether a rest the GM calls applies
  at once or opens on each player's sheet. These are checked like the rest of a system, travel in a
  system file, and the CHOICES IMPORT reads and writes a class's die. The builder's pages for them
  and the sheet come in the next pieces.
- **Tools to help contributors who use an AI coding tool.** None is needed, and `CONTRIBUTING.md` says what each is for. `AGENTS.md` holds the project's commands and
  house rules for any AI coding tool that reads it (Cursor, Copilot, Codex and others), and `CLAUDE.md`
  loads it for Claude Code, so there is one copy. `.claude/skills/` holds two shared skills, `builder-piece` (the steps for each builder piece)
  and `mutation-check` (breaking new code on purpose to see the tests catch it). Two helpers moved
  into `scripts/`: `mutation-check.js`, which runs the tests first, puts every file back and can
  undo a killed run with `--restore`, and `changelog-add.js`. The rest of `.claude/` (local
  settings) stays out of the repo.
- **The browser journeys run in four parts at once on CI.** Each pull request's journeys were run
  one after another on one machine, about 27 minutes. They now run on four machines at once, each with
  its own servers and database and a share of the tests, about 12 minutes. The check is still called
  Browser Journeys and passes only when all four parts do; a failed part uploads its own report
  (e2e-report-1 to 4). Nothing changes when they are run on a developer's machine. The builder's
  journey now finds PUBLISH's message by its words, as the formula box added a second status line.
- **Browser tests.** The first tests in a real browser (e2e/, Playwright): the real app started on a throwaway
  database, the GM signing in, building a system through the builder's screens, publishing it twice and switching
  the game to it; and a custom game played in two browsers at once, a player making a character in its words
  and numbers while the GM gives them an item and calls a rest, and the player seeing both. They run on every pull request; e2e/README.md says how
  to run them locally. The frontend's dev server can be pointed at another backend (API_TARGET).
- **Random systems for testing.** A generator makes a whole custom system from a seed, every part of the builder
  in play, and soak tests make, publish, load, share and republish each through the real routes, then play it as the
  game: health, conditions, rests, initiative, the bank and GIVE ITEM, with every part it turned off refused.
- **House rules for custom systems, in the format and in the game.** A system can list its own house rules, and a
  part, a sheet section, a condition or a formula's alternative can wait on one; the server checks them all and runs
  the game with them, hiding what waits on a rule that is off and never deleting it (a condition already on a token
  stays there, out of sight). The builder has a HOUSE RULES page to make them, ONLY WITH puts a part, a sheet section
  or a condition under one, and a formula can be worked out another way while one is on. TRY IT tries the draft with
  each on or off, and the GM switches them in TTRPG_SYSTEM's HOUSE RULES, beside the shared ones. PUBLISH's preview
  lists house rules and alternatives that change, and works its numbers out with the table's choices. The tour and HELP
  point to them.
- **A tour of the builder.** The first time the builder opens, eight short steps walk down its rail, lighting
  each page they explain. Skip it or finish it and it stays away, on any browser; START THE TOUR on HELP plays it again.
- **HELP in the builder.** A HELP page on the builder's rail: how each page works with a GO TO button,
  every function a formula can use, dice, health models, sharing and versions, and the built-in games to look at.
- **A "?" beside the builder's settings.** Every page from SETUP to TRY IT now explains its settings on
  hover or keyboard focus: what a box does, where it shows in the game, and what leaving it empty means.
- **Help for the builder, written.** The words of the builder's help in one place: a first-time tour,
  a topic for every page, and a reference for formulas, dice, health models and sharing; and the "?"
  that will sit beside each setting. They reach the screen in the next pieces.
- **SHEET IMPORT in the builder.** FEATURES' greyed PDF IMPORT is now SHEET IMPORT, a switch like the
  others, on to start. The CHARACTER SHEET page has DOWNLOAD FORM: the blank PDF players would get,
  made from the draft, to look at before publishing.
- **IMPORT for custom systems.** A custom system's character sheet has IMPORT now: download the blank
  PDF or the JSON template, fill it in, upload it back. The preview says what it left and why, and
  an upload never wipes what the GM wrote in the fields only the GM sets. NPC stat blocks keep
  importing for the built-in games only.
- **A fillable PDF for any custom system.** The blank form IMPORT hands out is now made for custom
  systems too, from the system's own sheet: a box for every field a player fills in, a dropdown for
  each choice, lines for the inventory. Filled in, saved and uploaded, it comes straight back in.
- **Importing a custom system's sheet, on the server.** A custom system now has an importer made
  from its own sheet, so a character filled in outside CITY_NET can be brought in: a JSON template
  to download and fill in, or a pasted stat block. The preview says what it left and why (worked
  out by the game, kept elsewhere, GM-only, not one of the choices). The windows come next.
- **PUBLISH shows what changes first.** From a system's second version on, PUBLISH in the builder
  stops to show what the new version changes, by change or by character: fields that go (their
  values kept), numbers old to new for each character or on the sample values, money, features and
  conditions. BACK TO EDITING, or PUBLISH. A first version still publishes at once.
- **The version preview, in words.** What publishing would change, written the way the builder will
  show it: by change or by character, each line saying what it means and whether anything is kept.
- **What PUBLISH would change, for each character.** The builder can now ask the server, before
  publishing, what the draft changes for every character playing the system: their own numbers
  (with token health and cash as the sheet shows them), anything they hold that stops showing, money
  in a currency being removed, and conditions left on their token. Nothing is written by asking.
- **What a new version changes, worked out.** Before publishing a custom system again, the server
  can say what the new version changes: fields gone or renamed, formulas, stat ranges, the health
  model, money, features and conditions, and for each character the values that stop showing (kept,
  never deleted) and the numbers that change. The PUBLISH screen that shows it comes next.
- **GIVE ITEM from a token, and the player's notice.** A GIVE_ITEM button on a character's or NPC's
  token opens GIVE.EXE with them already ticked. The player given something sees "THE GM GAVE YOU
  HEAVY PISTOL x2" with the GM's note, on their own screen only, until they close it.
- **GIVE.EXE.** A GIVE_ITEM button in the GAME tab opens a window, laid out like the shop, where the
  GM searches every catalogue, picks an item and how many, ticks who gets it (online or not, and
  NPCs on the map) and sees where it would land on each sheet before giving it free. A GIVEN folder
  keeps the last gifts. A game with no shops keeps its catalogue upload while GIVE ITEM is on.
- **GIVE ITEM's window, as logic.** Searching what the game can give, what each item is worth, where
  a gift would land on each sheet or why not, and the GIVEN list's lines, ready for the window. A
  preview can now ask about every player character at once.
- **GIVE ITEM can be switched off.** A custom system's FEATURES page has a GIVE ITEM switch, on
  to start and separate from SHOPS, so a game with no shops can still hand out loot. Off, the
  server offers nothing to give and refuses any GIVE.
- **The GIVEN list, for GIVE ITEM.** The server keeps the last 50 gifts in each game: who gave what
  to whom, when, and the note. A new table, empty until the first gift; nothing else changes.
- **Giving an item, on the server, for GIVE ITEM.** The GM or an editor can give an item to any
  player characters, online or not, and NPCs with a sheet: so many of it, free, straight onto each
  sheet. Anyone with no room for it is named and skipped while the others get theirs, a preview says
  where it would land first, and only the player given it is told, privately, with the GM's note.
- **What a GM can give, for GIVE ITEM.** The server now knows everything the running game can
  give: whatever its shops could sell (the CWN book on CWN, the GM's own uploads everywhere),
  leaving out any catalogue the game has turned off, and places a gift where buying it would,
  so many at once, all or none.
- **The CWN book on the server, for GIVE ITEM.** The server can now place any item from the CWN
  book, or a GM's own item on one of its shelves, exactly where the shop would: a weapon Stowed in
  a free row, a vehicle with its stats and immunity note, cyberware unplaced, everything else in
  the inventory. The shop's shelves now share one placement function, and a test holds the
  server's copy to it item by item.
- **Placing items on the server, for GIVE ITEM.** The server can now put an item from an uploaded
  catalogue onto any sheet exactly where buying it would: a free weapon or vehicle row, the
  cyberware table, or an inventory line. It's held to the shop's own placement by a test. The CWN
  book's shelves follow next, then the GIVE ITEM window.
- **Rests in TRY IT, and on the sample.** TRY IT can CALL A REST on its made-up character, dice
  rolled, with the line the game would log. The RESTS page shows what each rest does to the sample
  character, hurt to half health, as you edit it. Rests are complete.
- **Rests for the examples and starters.** A copy of CWN takes 1 System Strain off on a long rest,
  Cyberpunk RED gives LUCK back and Shadowrun gives Edge back each session, as their own buttons
  do, each kept in a new RESOURCES stat. Sword & Spell, Starfarer and Story First get rests that
  suit them. The built-in games themselves are unchanged.
- **Trying a draft's rest.** The server can run one of a draft's rests on a made-up character,
  previewed or rolled, through the game's own rules, for TRY IT and the RESTS page to show next.
- **Calling a rest from the GAME tab.** Under a custom game, TTRPG_SYSTEM has a RESTS panel for the
  GM and granted editors: pick a rest, rest every player character, the NPCs on the map too, or
  the ones ticked, see what each will get, and CALL it. Everyone sees a dice-log line each.
- **Conditions that end at a rest.** The builder's CONDITIONS page can end a condition AT A REST,
  with the rests that end it ticked beside it; the RESTS page's WEARS OFF is the same setting.
- **The builder's RESTS page.** Between CONDITIONS and TRY IT: switch the standard rests on or off,
  rename them, add the system's own, say which other rests each one counts as, what it refills
  (health, a number on the sheet, or a whole section, with amounts as numbers, formulas or dice),
  and which conditions wear off. Calling a rest in the game comes after.
- **Rests in the builder, as logic.** The builder can now read and change a system's rests the
  way the server does: renaming or switching the standard four, adding its own, what each counts
  as, what it refills under the system's health model and sheet, and the conditions it wears off.
  The RESTS page itself comes next.
- **Calling a rest.** The GM, or a granted editor, can preview or call one of a custom system's
  rests for every player character, the ones named, or chosen NPC tokens. Each sheet is written
  safely alongside anything a player types, health and conditions follow on every token, and
  everyone sees one dice-log line per character. The GAME tab's panel for it comes next.
- **What a rest does to a character.** The server can now work out a rest for one character: the
  rests it counts as first, then its own refills, health back through the system's own health
  model, sheet numbers kept between 0 and their maximum, and the conditions that end there taken off.
  A preview leaves dice unrolled. Calling a rest from the GAME tab comes next.
- **Rests, as data.** A custom system has rests: Short rest, Long rest, End of scene and End of
  session, each renamed or turned off, plus its own, twelve in all. Each one can count as other
  rests and refills, in order, health, a number on the sheet or a whole section of it. Amounts can
  be numbers, formulas or dice that use the character's own numbers. Conditions can now wear off
  at a rest. The builder page and calling a rest in the game come next.
- **A built-in game's own conditions in the GAME tab.** Under CWN, Cyberpunk RED, Shadowrun or
  Generic, the main admin sees a CONDITIONS panel in TTRPG_SYSTEM: the standard ten, and the
  table's own, added with a name, a drawn or uploaded icon and a description, or removed after
  asking. Token windows and the map pick up the change at once. The builder's CONDITIONS page and
  this panel now share one icon picker.
- **A built-in game's own conditions, server side.** CWN, Cyberpunk RED, Shadowrun and Generic can
  each keep conditions of their own beside the standard ten: a name, label, icon and description,
  with no modifiers or rounds, so the game's rules don't change. Tokens can take them, they survive
  a restart, every screen hears when they change, and only the main admin can change them. The GAME
  tab's panel for them comes next.
- **Conditions on the map.** A token with conditions shows up to four of their icons above it,
  then +N for the rest; pointing at an icon names it, and pointing at +N lists the others. Everyone
  sees them, on every kind of token, including in a game that has token health turned off and
  tracks harm through conditions alone. All the tokens on a map share one request for the game's
  list of conditions.

- **Conditions in the HEALTH folder, and BLIND and BLEED become conditions.** A token's HEALTH
  folder now has a CONDITIONS section: every condition on the token as a chip with its icon, and
  below them what each one means. Whoever may change the token's health can put conditions on
  from the game's list (+ CONDITION) and take them off, and sees how many rounds each has left and
  its modifiers; everyone else sees which conditions and what they mean. The injury map keeps the
  body; its BLIND and BLEED switches are now the Blinded and Bleeding conditions, and any token that
  had them keeps them, moved over on first start in every game's saved values too. The stream
  overlay shows a selected token's conditions in place of the two old flags.

- **Tokens can carry conditions.** The server now keeps a list of conditions on each token, put on
  and taken off by whoever may change its health: the GM, a granted editor, the player whose token
  it is, or the player given a friendly NPC. Only conditions the running game has are accepted: a
  custom system's own, or under a built-in game the standard ten as names and descriptions, with
  nothing that changes its rules. Everyone sees which conditions a token has; how many rounds one
  has left goes only to the GM. Like a token's health, each game keeps its own conditions when you
  switch systems. A condition put on for a number of rounds counts down each new round of a
  combat its token is in (in Shadowrun, once every pass is spent) and comes off when it runs out.
  The GM, the token's owner and a player given a friendly NPC can see the rounds left and each
  condition's modifiers. The windows that show and change them come next.

- **The builder's CONDITIONS page.** A new page between NPCS and TRY IT lists the ten standard
  conditions with on/off switches and the system's own below them. Each can be renamed (the
  standard name shows until you type one), given a short label for its chip, an icon (24 drawn for
  CITY_NET that follow the theme, or a picture you upload), a description, an end (when removed, or
  after a number of rounds) and modifiers on all rolls, a stat or a formula. + CONDITION adds one of
  your own, up to 60 in all, and deleting one asks first. Putting a standard condition back as it
  was saves nothing, as with WORDS. Conditions on tokens come next.

- **Conditions as part of a game system.** A custom system now carries its conditions: ten
  standard ones every system starts with (Blinded, Bleeding, Poisoned, Prone, Stunned, Grappled,
  Frightened, Unconscious, Restrained, Exhausted), each of which can be renamed, described, given
  modifiers and an end, or turned off, plus its own, up to 60 in all. A condition's icon is one of
  24 drawn for CITY_NET, or a small picture the GM uploads. It ends when removed or after a number
  of rounds, and its modifiers name a stat, a formula or all rolls; they're recorded now and will
  reach rolls once a system's own rolls are built. The builder's page for them, and conditions on
  tokens, come next.

- **Start a system from a genre starter.** In the builder's + NEW, A GENRE STARTER now works like
  A BUILT-IN EXAMPLE: a card for Sword & Spell, Starfarer and Story First saying what each holds,
  COPY under your own name, and LOOK FIRST to read one locked, marked as a starter.

- **Three genre starters for the system builder.** Ready-made starting points for a genre rather
  than a game, each ready to publish as it stands: **Sword & Spell**, fantasy on a d20 (six
  abilities with modifiers, proficiency by level, gold pieces, NPCs whose HP is rolled for their
  level); **Starfarer**, sci-fi on 2d6 (every modifier read from one table, a count of three
  wounds instead of HP); and **Story First**, a narrative one (six approaches rated 0 to 3, harm
  levels, milestones, nothing worked out by formula, credited to Fate Accelerated under CC BY).
  The server lists them apart from the built-in games and copies one like an example.

- **Cyberpunk RED and Generic as data, and Cyberpunk RED as an example to copy.** Cyberpunk
  RED's current EMP (Humanity / 10, rounded down) and Generic's nothing-at-all are now written in
  the builder's format and held to the games' own code over thousands of made-up sheets, like
  CWN's and Shadowrun's. They agree whenever Humanity is written as a number; the three places
  they can't (the code only works EMP out when Humanity itself changes) are written down and
  tested, for the day anyone moves Cyberpunk RED onto data. Cyberpunk RED joins the builder's
  examples, with its ten stats, eurodollars and Improvement Points, and the NPC generator's
  MOOK, SKILLED, PRO and ELITE tiers. The games themselves don't change.

- **Start a system from Cities Without Number or Shadowrun.** In the builder's + NEW, A BUILT-IN
  EXAMPLE now works: a card for each says what it holds (its health, how characters advance, its
  stats and formulas), and COPY makes it a new system of your own under the name you type, opened
  on SETUP, with no link back. LOOK FIRST opens the example in the builder to read: every page is
  there with its boxes and buttons locked, tabs and settings still open, SAVE and PUBLISH off, and
  TRY IT works as on your own systems. COPY TO CHANGE IT makes the copy from there. The built-in
  games themselves don't change.

- **Cities Without Number and Shadowrun as examples to copy.** Both are now whole systems in the
  builder's format, ready to publish as they stand: their stats, the names players see, a sample
  character, and their setup answers (one pool in meters for CWN; physical and stun with overflow,
  karma and nuyen for Shadowrun), around the same formulas already proven against the built-in
  games' own code. The server can list them, open one, and copy one into a new draft under a new
  name. The games themselves don't change: CWN and Shadowrun still run their own code. The
  builder's buttons for this come next.

- **The builder's TRY IT page.** A GM can now try a draft as a player would meet it, unsaved
  changes included: a made-up character on the draft's own sheet, its formulas worked out by the
  server a moment after typing; its health on a pretend token in the HEALTH folder's own panels,
  with what everyone else sees beside it and a log of what was done; and an NPC rolled from a tier
  at a chosen level, each result with its dice. Nothing is saved except SAVE AS THE SAMPLE
  CHARACTER, and RESET goes back to the sample. With this, a whole system can be built and tried
  in the builder without touching JSON.

- **What the builder's TRY IT page will do.** A made-up character starting from the sample in
  STATS & RULES (RESET goes back to it), typed numbers sent to the server so formulas are worked
  out from them, SAVE AS THE SAMPLE CHARACTER offered only when the stats differ and saving just
  the stats, and a pretend token for health that starts full (at the wound count where wounds are
  the token) and sets its maximum as the game does. The page itself comes next.

- **Trying a draft's health.** The server can now take a made-up character's health under a
  draft's health model, on a pretend token: apply DAMAGE, HEAL or a model's own action through
  the game's own rules, and draw the HEALTH folder for the owner and for everyone else. Nothing is
  saved, and the draft needn't be published. It's for the builder's TRY IT page, which comes next.

- **ATTACK AS.** When an attack is set up, the attack panel now offers ATTACK AS beside YOU: a
  player, each friendly NPC the GM gave them; the GM, each NPC with a sheet on the target's map.
  Picking one lists its weapons and LUCK and fires as it. Players with no NPC see the panel as
  before. NPC control is now complete.

- **Playing a friendly NPC the GM gave you.** In ID.EXE, a player the GM gave a friendly NPC now
  gets OPEN_SHEET on it, a read-only copy of its sheet whose roll buttons roll as the NPC, and
  the HEALTH controls a token's owner has. The GM's own NPC sheet window, opened from a token, now
  rolls as that NPC too; before, nobody could roll from an NPC's sheet. Attacking with the NPC
  from the attack panel comes next.

- **Attacking with an NPC.** The sheet attacks of Cities Without Number, Shadowrun and Cyberpunk
  RED can now be made with an NPC: by the GM with any NPC, and by a player with the friendly NPC
  the GM gave them. The attack uses the NPC's weapons, numbers and wounds, starts from the NPC's
  token on the map, spends the NPC's LUCK, and the log names both ("Rex (Vex) attacks ..."). A
  player's own attacks are unchanged. The window comes next.

- **Rolling from an NPC's sheet.** A sheet roll or an ability roll can now be made from an NPC's
  sheet: by the GM for any NPC, and by a player for the friendly NPC the GM gave them. It uses the
  NPC's own numbers and wounds, and the dice log names it ("Vex rolled Shoot for Rex"). Before, no
  one could roll from an NPC's sheet at all. A player's own rolls are unchanged. The window and
  attacks from an NPC's token come next.

- **A friendly NPC's sheet, for the player the GM gave it to.** The server now lets a player the
  GM gave control of a friendly NPC read that NPC's sheet, read-only, with its token's HP and armor
  filled in as on the GM's window. Nobody else gets it, an enemy's is never handed over, and
  nothing about it can be changed this way. The window comes with the rest of NPC control.

- **A friendly NPC's health, for the player the GM gave it to.** The server now lets a player the
  GM gave control of a friendly NPC change its health and injuries, as they do their own token's,
  and sends them its health in full. They still can't change the rest of the token, an enemy is
  never handed over, and being named in the grant needs a signed-in player (Secure Mode). The
  windows that use it come with the rest of NPC control.

- **A level for a custom system's NPCs.** In ID.EXE, on an NPC token with no sheet, a custom
  system's GM now sets a LEVEL (0 to 99) beside the tier, and GENERATE_SHEET works the tier out and
  rolls it for that level. The built-in systems' tier picker is unchanged. The NPCS page is now
  complete.

- **The builder's NPCS page: a stat block of their own.** STAT BLOCK chooses whether NPCs are
  written down on the character sheet or on a stat block of their own, which starts as a copy of
  the character sheet and is edited with the same designer as CHARACTER SHEET. On a stat block
  there is no WHO SEES IT or WHO CHANGES IT, since only the GM sees and changes an NPC's sheet,
  and the preview shows it as the GM sees it. BACK TO THE CHARACTER SHEET asks first and keeps the
  tiers, which offer the stat block's fields.

- **The builder's NPCS page: tiers.** The NPCS page lists a system's tiers with their HP and
  defense, the first marked DEFAULT, with arrows to reorder, + TIER (up to 20) and REMOVE TIER,
  which asks first. A tier's name, HP, defense and starting values are set in boxes that take a
  number, a formula with @level or dice; what the server can't read shows under its box a moment
  after typing. TRY IT rolls the tier at a chosen level and shows each result with its dice,
  making nothing. The STAT BLOCK tab comes next.

- **What the builder's NPCS page will change.** Giving NPCs a stat block of their own (a copy of
  the character sheet, edited with the CHARACTER SHEET designer) or going back to the character
  sheet. Adding, renaming, reordering and removing tiers (up to 20, the first the default); a tier's
  HP, defense and starting values as numbers, formulas with @level or dice, text as written, blank
  leaving the field empty. A tier is only offered fields a GM fills in, never a linked value or a
  formula. TRY IT's results and mistakes, shown box by box. The page itself comes next.

- **NPC tiers at a chosen level, and tried out.** GENERATE_SHEET now works a custom system's tier
  out for the level the GM asks for (1 when none is given). The server can also roll one of a
  draft's tiers for a level without making anything, each box with the dice that came up or what
  is wrong with it, for the builder's TRY IT. The ID.EXE level box and the builder page come next.

- **NPC tiers that roll.** A custom system's NPC tier can now give HP, defense and any number on
  the stat block as a number, a formula reading the NPC's level (`12 + floor(@level / 3)`), or dice
  (`3d6`, `@level d8 + 4`). The server works each one out and rolls it with the game's own formula
  language when the NPC is made, holding HP and defense to the token's limits; a mistake in one is
  reported with what is wrong. For now every NPC is made at level 1; choosing the level, and the
  builder page that writes tiers, come next. The built-in systems' tiers are unchanged.

- **A custom system's characters show their public details in ID.EXE.** INFO on a player's token
  now lists the character's name and every field the system's sheet shows to EVERYONE, by the
  sheet's own labels, as the built-in systems show handle, name and role. A value that decides
  whether attacks hit never shows. The built-in systems' INFO is unchanged.

- **The builder's CHARACTER SHEET page: a live preview.** Beside the layout, the sheet is drawn by
  the game's own sheet renderer for a made-up character (the SAMPLE values from STATS & RULES, with
  formulas worked out from them), a moment after each change. It can be seen as its owner (GM-only
  fields locked), as the GM, or as everyone else, who get the name and each EVERYONE field, never
  a value that decides whether attacks hit. Typing in it tries the sheet out and saves nothing.
  CHARACTER SHEET is now complete.

- **The builder's CHARACTER SHEET page: fields.** A field can be named, made a number, text, long
  text or pick-one (its choices typed a line at a time), shown to the owner and GM or to everyone,
  marked as deciding whether attacks hit (never shown to anyone else), left to the player or to
  the GM alone, given a hint, moved to another section, and taken off. Formulas, stats and linked
  values (HP, armor, the bank) say what they are and keep their kind. Stats, formulas and starter
  fields taken off, or added after customizing, wait in NOT ON THE SHEET YET until placed. A live
  preview comes next.

- **The builder's CHARACTER SHEET page: tabs and sections.** A system's sheet shows as the game
  would draw it, AUTOMATIC from its stats, formulas and health model, until CUSTOMIZE copies it to
  arrange by hand (BACK TO AUTOMATIC asks first). Tabs, their sections and their fields are listed
  with arrows to reorder them. A tab can be renamed, with a refused name explained right there, and
  removing one asks which tab its sections move to; removing the last makes the sheet one page,
  and + TAB splits it again. A section can be renamed, moved to another tab, shown as a list, grid
  (with columns), notes or items, and removed, which asks first when it holds fields. Field
  settings, the tray and a live preview come next.

- **What the builder's CHARACTER SHEET page will change.** Customizing copies the starter sheet in
  and going back to automatic drops it. Tabs can be added, renamed (never blank or repeated), moved
  and removed, their sections moving to another tab, and removing the last makes the sheet one
  page. Sections and fields can be added, renamed, restyled, moved and removed. Stats, formulas and
  starter fields taken off wait in a tray to be placed again, and the header forgets fields that
  left. Every sheet keeps its Name field. A formula's kind never changes and nobody edits it, and a
  value that decides whether attacks hit is never shown to everyone. The page itself comes next.

- **A draft's character sheet, shown without saving.** The server can now answer, for a draft
  still being edited, the sheet it would be drawn with and the starter sheet it would get without
  one of its own, for the builder's CHARACTER SHEET page to preview and to copy when you customize.
  The starter keeps fields for parts that are off (cash with the bank off), so turning a part back
  on brings them back on a customized sheet too. Nothing is saved and play never sees it.

- **The builder's STATS & RULES page: formulas.** FORMULAS lists each formula with the name
  players see, its formula written the rulebook way, and its value for the sample character,
  worked out by the game's own engine a moment after you stop typing. A mistake shows in red under
  its formula while the others keep their values, and each formula says which others read it. An
  INSERT panel puts a stat, formula, table or function at the cursor. STATS & RULES is now
  complete.

- **The builder's STATS & RULES page: stats and tables.** STATS lists the numbers players fill in,
  in groups you name, each with its lowest and highest value, the stat it's tied to (a skill to its
  ability) and a SAMPLE value for a made-up character. Each group becomes a section of the starter
  sheet. TABLES holds lookups such as an ability score's modifier, as "up to / gives" rows, with a
  TRY IT box. Formulas, with their live values, come next.

- **What the builder's STATS & RULES page will change.** Adding, renaming and removing stat groups
  and stats (with their lowest, highest and ties), the sample character, formulas with their names,
  and lookup tables with their rows. A new entry's id comes from its first name and never changes,
  and is never one something else already has. Removing a stat takes its sample and any skill's tie
  to it. Each formula knows which others read it, and the server's problems are matched to the
  formula they belong to. The page itself comes next.

- **Formulas worked out while you write them.** The server can now work out a draft's formulas
  from its sample character without saving anything, for the STATS & RULES page to show each
  formula's value as you type. A formula with a mistake, and any formula that reads it, is left
  out so the others still show; a loop is reported with its path. The game itself only ever runs a
  published system, so none of this reaches play.

- **A custom system's stats.** A system can now list the numbers players fill in, in groups
  (abilities, skills, anything), each with a name, an optional lowest and highest value, and a
  skill optionally tied to an ability. Until a system designs its own sheet, the starter sheet
  shows each group as a section, so formulas like "16 − (level + best of STR, CON)" finally have
  boxes to read. Formulas can carry a name players see on the sheet ("Physical save"). The builder
  can save a made-up sample character with the draft, for checking formulas. The STATS & RULES
  page that edits all this comes next.

- **The builder's FEATURES page: the bank.** BANK opens out to the system's currencies and its
  celebrations. Each currency is counted in whole numbers, decimals (with its symbol before or
  after, and a point or a comma) or coins (each with its worth), and shows how an amount will read.
  Each has its own debt and below-zero switches, and an icon: one of the five, or one you upload.
  The first currency is the main one, the balance every bank account already holds. Another can be
  made main, and an extra one is removed only after asking. Whale status is written the way people
  write money ("500 gp") and read back in the main currency.

- **The builder's FEATURES page: parts and shops.** Every part of the app as a switch with a line
  saying what it does, all on unless turned off. XP awards, death saves, luck and PDF import show
  as off and greyed, since a custom system can't use them yet. SHOPS opens out to the app's shop
  buildings, its catalogues and its other buildings, each renamed (blank keeps the app's name) or
  turned off, and each catalogue priced in any of the system's currencies. A catalogue whose part
  is off is greyed. The bank's settings come next.

- **The builder's WORDS page.** One table of the app's terms, grouped (characters, money, play,
  vehicles), with a box for each one's singular, plural and short form. The app's own word shows
  faintly in every empty box and is what a blank box means. The last column reads each term as
  players will see it, and RESET puts a term back. A term whose part is off in FEATURES is greyed.
  Every change autosaves like the rest of the builder.

- **What the builder's WORDS and FEATURES pages will change.** A system's own words for the app's
  terms; which parts of the app it uses; its names for building types and shop catalogues, and
  the currency each catalogue sells in; its currencies, counted in whole numbers, decimals or
  coins; and the bank's celebrations. Anything left blank stays the app's own and isn't stored.
  Removing a currency puts its catalogues back on the main one, and making another currency the
  main one keeps every catalogue's prices where they were. All of it is checked against the
  server's own rules. The pages themselves come next.

- **The builder's SETUP page.** The page a new system opens on asks five things, each saved as
  you answer: what the system is (its name, refused if another system has it, plus description,
  author and license); how characters get hurt, with each health model's own settings and a live
  preview of the HEALTH section every character sheet will start with; how characters grow; the
  dice it rolls most; and how distance is measured. When characters already play the system, it
  says that changing their health changes their sheets once you publish, keeping their numbers.
  Leaving the builder now warns you only if your latest changes couldn't be saved.

- **What the builder's SETUP page will ask and show.** The core questions read from a system and
  written back: its description, author and license; how characters get hurt, with each health
  model's usual starting shape; how they grow; the dice it rolls most (up to eight); and how
  distance is measured. Also the preview of the HEALTH section a character sheet starts with,
  checked against the server so it never shows something the game wouldn't build. The page itself
  comes next.

- **One place for your systems: the builder.** The GAME tab's SYSTEMS.EXE button is now SYSTEM
  BUILDER, and opens the builder on MY SYSTEMS, with the system the game runs already open when
  it's one of yours. Everything SYSTEMS.EXE did happens there, so the SYSTEMS.EXE window is gone.
  With no system open yet, MY SYSTEMS is the only page, and SAVE and PUBLISH wait until you open
  or make one.

- **The builder's new MY SYSTEMS page, ready to be put in.** Every system as one line: its name and
  version, its description, who made it, when it changed, where it came from and how many
  characters are played in it, then its badges. Clicking a line opens it out with OPEN, RENAME,
  DUPLICATE, EXPORT and DELETE. + NEW makes a system and opens it on SETUP; INSTALL A FILE offers
  OPEN IT once it's in. DELETE is off for the system open in the builder as well as the one the
  game runs. The builder starts using it in the next update.

- **The system list says more about each system.** Each one now comes with its description, its
  author and how many players' characters are played in it (NPCs aren't counted), for the
  builder's MY SYSTEMS page to show under each name.

- **The system builder opens.** OPEN IN BUILDER in SYSTEMS.EXE, or CREATE for a new system, opens
  the builder over the whole window. Its sidebar is an icon rail like the map's, which widens to
  show the names when you point at it: EXIT TO MAP where the power button sits, MY SYSTEMS, the
  pages (SETUP, WORDS, FEATURES, STATS & RULES, CHARACTER SHEET, NPCS, TRY IT, PROBLEMS), each
  saying what it is for, and SAVE and PUBLISH at the foot. MY SYSTEMS lists every system with its
  badges, and picking one opens it in the builder. PROBLEMS lists what stops a system from being
  published, and PUBLISH opens it instead of publishing while there are any. The bar along the top
  names the system and its version; a status line along the bottom says when the draft was last
  saved. The other pages say what they will hold; they come in the next updates.

- **How the builder will save.** Changes are saved by themselves about five seconds after you
  stop editing, and always when you leave; SAVE saves at once and PUBLISH makes the system what
  the game runs. Leaving the builder only warns you when a save failed. An edit made while a save
  is under way is never lost, and two saves never run at once. Publishing a system now tells every
  open browser, so sheets drawn from the old version update straight away. The builder screen
  itself comes next.

- **SYSTEMS.EXE, the GM's own game systems in one window.** A SYSTEMS.EXE button under the game
  system picker, in the GAME tab, opens it, for the main admin only. It lists every system the GM
  has made or installed, with badges for the one running, its version, unpublished changes,
  problems and whether it was installed from a file. Beside the one picked are its facts and
  RENAME, DUPLICATE, EXPORT .CITYSYS and DELETE. A name already in use is refused right in the
  rename box, which stays open to try another. The picker shows each change at once.

- **SYSTEMS.EXE makes and installs systems.** NEW makes a draft from a name, refusing one already
  in use right where it was typed. INSTALL takes a .citysys file, chosen or dropped, and shows its
  cover, what it holds and any problems before anything changes, then offers what fits: INSTALL,
  BRING IT BACK for one deleted here, UPDATE for one already here, or REPLACE, which asks first
  when the copy here was changed, always beside KEEP BOTH. A name already taken is shown as the
  copy name it will get. The place to choose or drop a file is roomier and sits centered in its
  folder.

- **What the SYSTEMS.EXE window will say.** The badges on each system (RUNNING, PUBLISHED v3,
  UNPUBLISHED CHANGES, a problem count, INSTALLED), the facts beside the one picked, and, for a file
  about to be installed, what it holds and which buttons it offers: INSTALL, BRING IT BACK, UPDATE,
  or REPLACE with a warning when the system was changed here, always beside KEEP BOTH. Also the
  requests the window sends. Nothing on screen uses it yet: the window comes next.

- **A new system can't take a name already in use, and an installed system can always be
  updated.** Creating a system with the name of another is refused, as renaming is. Installing a
  newer file of a system already here now always offers to update it. If it was changed here
  since it was installed, updating asks first, since those changes are replaced, rather than
  being refused outright. An updated system keeps the name it has here, so one the GM renamed
  stays renamed, and browsers fetch the update straight away.

- **The system list counts each system's problems, and an install says its name first.** The list
  of a GM's systems now says how many problems each draft has, so SYSTEMS.EXE can mark them without
  opening each one. Looking at a file before installing it now says the name it will go in under
  ("Vault Knights copy" when that name is taken), for each way of installing it, and how many
  currencies it has.

- **A system can be duplicated, and an install is never stopped by a name.** A duplicate is a new,
  unpublished system made from the original's draft, unpublished changes included, and named
  "Hearth copy", "Hearth copy 02" and so on. Installing a file whose system has a name already
  here now installs it as a copy the same way, rather than putting two systems of one name side by
  side. The system list also says which systems were installed from a file and which were made
  here; a duplicate counts as made here. The SYSTEMS.EXE window that shows all this comes later.

- **A system can be renamed.** The new name reaches the system picker and the running game at
  once, with no republish, and a draft's unpublished changes stay unpublished. A name another
  system already has is refused ("Another system is already called Ember."), whatever its capitals,
  so the GM can pick another. The SYSTEMS.EXE window that offers it comes later.

- **How a copied system is named.** When a second system would share a name with one already
  here, it becomes "Hearth copy", then "Hearth copy 02", "Hearth copy 03" and so on. Names match
  regardless of capitals or spaces at either end, a copy of a copy counts on instead of becoming
  "Hearth copy copy", and a long name is shortened to fit. Nothing uses it yet: duplicating a
  system and installing a second copy of one come next.

- **The map's ruler reads in a custom system's own unit.** Meters, yards, squares or hexes, for your
  own line and everyone else's. Every map and floor keeps its own scale, untouched. In zones, the
  ruler draws its line with no number. Built-in systems read feet exactly as before.

- **What the ruler will read in a custom system's unit.** Feet as always for every built-in
  system. Meters and yards are converted from the map's feet, so no map needs its scale redone.
  Squares and hexes count the map's own squares, and zones show no number. Nothing on screen uses
  this yet.

- **A custom system tells the browser its distance unit.** The server now sends the unit a system
  chose in its setup answers (meters, feet, yards, squares, hexes or zones). It sends feet, which
  the ruler has always used, where the system gave none. Nothing reads it yet.

- **Each currency's icon, chosen in the admin panel.** In a custom system with currencies of its
  own, CURRENCY_ICON lists every currency with NONE, the five built-in icons and UPLOAD, for a small
  PNG, WebP or SVG. BANK.EXE shows a currency's icon beside its amount. The sidebar's BANK button
  shows the main currency's icon, else its symbol. A change reaches every open game without a
  reload. Built-in systems keep today's single table-wide icon.

- **Currency icons can be uploaded and set.** The main admin can upload a small PNG, WebP or SVG
  (up to 0.25MB). It's served sandboxed, like battle maps, so an SVG can't run anything. The
  admin can then set it, or one of the five built-in icons, as a currency's icon in the running
  system, without republishing it or touching unpublished work in its draft. Everyone's game is
  told the system changed. There's no button for it yet.

- **A custom system's currencies can each have an icon.** Either one of the five CURRENCY_ICON
  has always offered, or a small image the GM uploads, held only as the address of a stored file
  and never as the image itself. Anything else is refused. Nothing sets or shows one yet.

- **The GM's money windows in a custom system's own currencies.** PAY_PLAYERS picks the currency
  to pay in, reads the amount as written, and says what each player will get. BANK_ADMIN edits
  every account a player has, each its own way, and refuses what a currency doesn't allow before
  saving. In the house rules, BUY WITH MONEY YOU DO NOT HAVE gives way to a note of what each
  currency allows when a player is short. Built-in systems keep today's windows and rule.

- **The shop in a custom system's own currencies.** Every shelf, the sell list and the cart price
  things in the currency of the catalogue they come from. The cart totals each currency on its
  own, says when one is short, and asks once how to cover every short currency, offering only
  what each allows. A currency that allows no way to cover it refuses the cart and says which. The
  receipt has a total for each currency, and the header lists every account. Built-in systems
  keep today's shop.

- **BANK.EXE in a custom system's own currencies.** A list at the top shows every account, the
  main one first, with what is owed beside it; picking one shows its balance and debt in the boxes
  below. Amounts are written the system's way ("20 gp 4 sp 7 cp", "$4.34") and typed the same way.
  The amount box says how it read what you typed, or why it can't, before CONFIRM. A currency that
  can't be owed has no DEBT box. When the bank refuses, the window says why in that currency. The
  celebrations run only if the system turned them on. Built-in systems keep today's window.

- **The money windows' words and sums for a custom system's currencies.** What the bank, the shop
  cart and the GM's money windows will say in a system's own currencies: an amount that can't be
  read, why the bank refused, and how to cover a shortfall. Also the cart's total for each
  currency, checked against the server's own checkout on 2,000 generated carts. Whether the bank
  celebrates follows each custom system's choice. Nothing on screen uses this yet.

- **A sale in a custom currency is never short.** Selling more than you buy, with a balance
  already below zero in a currency that allows it, was treated as a shortfall: the player was
  asked how to cover it, then refused. The shop now just pays them, as the built-in checkout always
  has.

- **The bank's celebrations are a custom system's choice.** First payday, overdraft, debt cleared
  and whale status run in a custom system only if its GM turns them on, and whale status also
  needs a threshold the GM sets in the system's main currency. The built-in systems keep them as
  they are. Nothing on screen uses this yet.

- **Catalogue prices are read in each catalogue's currency.** In a custom system with currencies, a
  GM writes "15gp", "$4.34" or "1.234,56 €"; the preview shows how each price was read, and anything
  that could be misread is refused with the reason. The built-in systems read prices as before.

- **Shops check out in a custom system's currencies.** A cart is paid from each currency's own
  account, all at once or not at all, and a shortfall is covered only as that currency allows. The
  shop window follows later. The built-in checkout is unchanged.

- **Amounts can be read as people write them.** "$4.34", "1.234,56 €", "2gp 5sp" and "120 Honor" read
  as exact amounts, and what could be misread is refused: a bare "15" in a currency of several coins,
  "4,34" where the point is the decimal mark, or more decimals than the currency has. Nothing uses it
  yet; catalogue prices and the bank's boxes will.

- **A shop cart can be worked out in several currencies.** Each item is priced in its catalogue's
  currency, each currency is settled on its own account, and a shortfall is covered only as that
  currency allows. Nothing uses it yet; the built-in checkout is unchanged.

- **The bank works in a custom system's currencies.** Withdrawing, borrowing, paying debt, PAY_PLAYERS
  and the GM's bank edit act on the currency asked for, or the main one, and keep to its debt and
  negative switches; a refusal is told to the player. Balance updates list every currency. The bank
  windows follow later. The built-in systems keep today's bank exactly.

- **Each shop catalogue can be priced in its own currency.** A custom system names a catalogue's
  currency beside its name, so a guild hall can sell for Favor while the market sells for Gold; a
  catalogue that names none uses the main currency. Nothing uses it yet.

- **The bank's rules, per currency.** One place now says what a withdrawal, borrowing, paying debt and
  the GM's own edit may do in a currency: a custom currency borrows only with debt on and goes below
  zero only with negative on. Nothing uses it yet. The built-in systems keep today's bank exactly.

- **The bank can hold a custom system's further currencies.** A new table starts empty and keeps each
  extra currency's balance and debt. A system's first currency is the account every player already
  has, so no money moves. Nothing uses it yet. The built-in systems keep their single account.

- **A custom system can describe its own money.** Any number of currencies, each with coins (gold,
  silver, copper, shown as 12 gp 3 sp 4 cp) or a symbol and decimals ($4.34, £1,234.56, 1.234,56 €,
  ¥1,234), and whether a player may owe or go below zero in it, both off unless the GM turns them on.
  Nothing uses it yet; the built-in systems keep their single money.

- **The map-token tests check health bars.** Their stand-in for the health bar named a file that does
  not exist, so it was never used, and no test checked that a bar is drawn. It now replaces the real
  one, and the tests check that the GM sees bars on enemy and friendly tokens, players do not, and a
  player token shows one while its owner is online.

- **The windows follow a custom system with token health turned off.** No health bars on the map or
  the stream, no HIT_POINTS button, no MAX HEALTH to set, and no health panel in the token window.
  The HEALTH folder stays only for what the GM still keeps there. The built-in systems are unchanged.

- **A custom system can turn token health off, on the server.** Its tokens take no health actions, it
  has no health model, and its character and NPC sheets lose the HP fields and the HP bar. A sheet's
  token AC field now leaves with combat the same way. The health windows follow in the next piece.
  The built-in systems are unchanged.

- **A custom system can turn NPC tiers off, and no longer offers IMPORT.** With tiers off,
  GENERATE_SHEET makes an untiered sheet and the tier picker goes. The IMPORT button is hidden on a
  custom system's sheets, since there is no importer for one. The built-in systems are unchanged.

- **A custom system can turn combat off.** Tokens lose their attack buttons and their defense (AC or
  DV) in the token window, and the server starts no attack. The built-in systems are unchanged.

- **A custom system can turn initiative off.** The tracker, its sidebar button and panel, ROLL INIT on
  NPC sheets, ADD TO INIT on tokens and the INITIATIVE FOLLOWS BUILDING house rule are hidden, and the
  server starts no tracker and takes no rolls for it. A combat left from before is kept and comes back
  with initiative. The built-in systems are unchanged.

- **A custom system with cyberware turned off has no ripperdoc.** Its cyberware catalogues leave the
  shops, and the ripperdoc with them. Custom sheets have no cyberware table, so nothing else changes.
  The built-in systems are unchanged.

- **A custom system with vehicles turned off has no garage.** The garage and its vehicle catalogues
  leave the shops, and any shop left with nothing to sell is no shop. Custom systems have no vehicle
  seats yet, so nothing else changes. The built-in systems are unchanged.

- **The windows use a custom system's building and catalogue names.** The building type picker,
  the building window, the shop's shelves, the catalogue window and its file, and the shop setup steps
  use the system's names and leave out what it turned off. A building whose type was turned off keeps
  it, and saving the building no longer trips over it. CATALOGUES.EXE now calls the gear catalogue
  "Gear" outside CWN, as the shop already did.

- **A custom system can rename or turn off building types and shop catalogues.** A Ripperdoc can be
  a Temple and Cyberware can be Relics; a type or catalogue the system turns off sells nothing. The
  server follows this now, and the windows come next. Buildings keep their type, so turning one back
  on brings its shop back. The built-in systems are unchanged.

- **Custom systems have shops.** A custom game gets building types and shops, selling what its GM
  uploads, with every purchase landing in the inventory as on the generic sheet. A custom system can
  turn its shops off, and one with the bank off has no shops either. The buy-back setting uses the
  system's own word for shops. The built-in systems are unchanged.

- **A custom system with the bank turned off no longer offers it.** The BANK button, VIEW_BANK,
  the bank windows, PAY_PLAYERS, CURRENCY_ICON, BANK SOUNDS and the overdraft house rule are hidden.
  The built-in systems, and a custom system that keeps its bank, show them as before.

- **A custom system with the bank turned off has no money.** The server moves no money, tells no
  balance and refuses a shop checkout, and the sheet drops its cash field. Every account is kept as it
  was, so turning the bank back on brings the money back. The bank buttons themselves go in the next
  piece. The built-in systems are unchanged.

- **The app can ask which parts a custom system uses.** A custom system's choice to turn off the
  bank, shops, vehicles, cyberware and its other parts now reaches the server and every window, ready
  for the pieces that hide them. Nothing is hidden yet, and the built-in systems have every part on.

- **A custom system's words reach the building GM notes and the admin GAME tab.** The GM NOTES
  folder, its header and editor, BANK SOUNDS and the INITIATIVE FOLLOWS BUILDING house rule use the
  words a custom system's GM chose for the GM, the bank and initiative. The built-in systems keep
  their wording exactly. The XP window, the vehicles window and the shop buy-back rate keep theirs
  until custom systems can have those parts.

- **A custom system's words reach the initiative tracker and the dice log.** START, JOIN and END
  INITIATIVE, the INIT score, the turn counter and the dice log's "rolled INITIATIVE" lines use the
  words a custom system's GM chose for initiative and the turn. The built-in systems keep their
  wording exactly, ROUND and PASS included. The first tracker's 1d20 roll window, which nothing
  had opened since players began joining from the tracker itself in July, was removed.

- **A custom system's words reach the shops and the bank button.** The shop's messages, receipt
  and refusals, the steps for stocking an empty shop, and the SHOP, VIEW_BANK and SHOP_CATALOGUES
  buttons use the words a custom system's GM chose for shops, money, the bank, the GM and
  characters: a game that calls its shops MERCHANTS says "NOTHING HERE THIS MERCHANT WOULD BUY".
  A term the system did not rename keeps today's text, and the built-in systems are unchanged.
  Custom systems get shops of their own in a later piece.

- **A custom system's words show on the sheet, the token window and the HEALTH folder.** When the
  GM who built a custom system gives hit points, the character, the GM or initiative a name of
  their own, those places use it: a game that calls hit points VIGOR shows VIGOR where HIT_POINTS
  was. A term it did not rename keeps today's text. Nothing changes for the built-in systems, and
  no custom system can be made yet.

- **Custom game systems can rename the app's words.** A system's own words for terms such as HP,
  credits, level and GM now reach every window, ready for the windows to use them. Nothing on
  screen changes yet, and the built-in systems keep their wording exactly.

- **Custom game systems can be shared as files.** A published system exports as one readable
  `.citysys` file, and installs on another server after a preview that changes nothing: as a new
  system, an update, or a second copy beside it. It is never merged, and a file never carries
  characters. Deleting a custom system now hides it instead, so reinstalling its file brings it
  back with every character played in it.

- **Custom game systems choose how health works.** Creating one asks how its core works: the
  health model (one pool, two tracks, damage types, harm levels, a wound count, hit locations, or
  none), how characters advance, its common dice and its unit of distance. Each health model
  takes damage by its own rules and has its own HEALTH folder, and other players still see a
  description, never a number. The built-in systems' health is unchanged.

- **Custom game systems can keep fields for the GM, and give NPCs their own stat blocks.** A
  player sees a GM-only field, such as XP or an awarded item, but cannot change it, including by
  uploading a sheet. NPCs can have a shorter layout and power tiers for GENERATE_SHEET.

- **A published custom game system can run the game.** It appears in the game system picker
  beside the built-in ones, players' sheets are drawn from its own layout by the same sheet
  window, and its derived values are worked out on every save. Players' browsers receive the
  sheet's layout and wording, never its formulas. There is no editor for building one yet.

- **Custom game systems can be stored.** Each one keeps a draft the GM edits and a published
  copy a game would run. A draft can be saved half-built, but it cannot be published until
  its problems are fixed, and the system a game is running cannot be deleted. Only the main
  admin can reach any of it, and nothing in the game uses these yet.

- **The first piece of the system builder.** An engine that works out a sheet's derived
  values (modifiers, saves, maximums) from a written description instead of code, with a
  safe formula language that can only do arithmetic. It is not switched on for anything:
  every sheet is still worked out exactly as before. It is proven by restating CWN's and
  Shadowrun's derived values as data and checking the results match the existing code on
  thousands of generated sheets.

---

## [1.14.11] - 2026-11-24

Picking an NPC from the library when you need one.

### Added

- **FIND in NPC_LIBRARY.EXE.** A box at the top narrows the library as you type, by the NPC's name or its folder; every
  word has to match ("tygers boss"). Esc clears it.
- **PLACE an NPC straight from the library.** Each row has PLACE: it puts a new token for that NPC in the middle of your
  view (on the battle map and floor you're looking at, if you're on one), already using the NPC's sheet. PLACE AS at the
  top picks ENEMY or FRIENDLY. The library says what happened, or what went wrong.

### Changed

- **The library says how ATTACH works.** ATTACH only shows with an enemy or friendly token selected on the map, which
  was easy to miss; with none selected, a line now says to select one there to give it an NPC.

### Fixed

- **An NPC made from an unnamed token is listed by its name.** GENERATE_SHEET on a token with no name labels the NPC
  "Token #13698" in the library, and the label stayed even after the sheet got a Name. The library, the sheet's window
  and a token PLACEd for it now use the sheet's Name (a label you gave it yourself is kept).
- **A PLACEd NPC starts with its HP.** Its new token takes the HP of a token already using that NPC, or what its sheet
  holds, at full, instead of 0/0.

---

## [1.14.10] - 2026-10-22

Node.js's October 2026 security fixes.

### Security

- **The server runs Node.js 24.** Node.js's security release of 21 October 2026 fixed ten flaws,
  the worst an out-of-bounds write in its Brotli decoder that could let an attacker run code on the
  server (CVE-2026-111497). The fixes came only for Node 22, 24 and 26; CITY_NET's server ran
  Node 20, which is past its end and gets no more fixes. The server's image now runs Node 24
  (24.22.1 or newer), as do the build and the tests. That also covers the replies to the server's
  own requests (the in-app updater asking Docker Hub, and the sheet import), which Node decodes too.
- **Compressed request bodies are refused.** The server used to decompress any request body
  labelled as compressed, with that same decoder, from anyone who could reach it, signed in or
  not. No browser compresses what it sends to CITY_NET, so the server now answers such a request
  with 415 instead of decompressing it, whatever Node it runs on.
- **Manual installs need a fixed Node.** `setup.sh` and `setup.ps1` now accept only Node.js
  24.22.1+ or 22.23.4+ (they asked for 18 or newer), and the server says at start when the Node it
  runs on lacks the fixes. No exploitation in the wild had been reported when this was released.

PHP's flaws of the same week (PHP2Shell, CVE-2026-109618 and -109619) don't touch CITY_NET: nothing
in it runs PHP.

---

## [1.14.9] - 2026-10-15

Dev builds reach installs set up before 1.8.1.

### Fixed

- **Dev builds on an older docker-compose.yml.** An install set up before 1.8.1 still has a
  `docker-compose.yml` that names its images `:latest` (an in-app update replaces the images, never
  that file). On one, ticking LOOK FOR DEV BUILDS changed nothing that mattered: every update
  downloaded and restarted on the stable release again. Now, when the server is on dev builds and
  its compose file doesn't follow `IMAGE_TAG`, ticking the box or updating changes just its two
  CITY_NET image lines to follow it, keeps the original beside it
  (`docker-compose.yml.before-dev-builds-<time>.bak`), and touches nothing else in the file.

### Under the hood

- **The real-Docker updater check starts from an old install.** It now begins with a compose file
  from before 1.8.1, as many real installs have, and recreates a real install's state: dev builds
  turned on, the server restarted, still on the stable release. From there one in-app update must
  land on the dev build. It failed exactly as the real install did before this fix, and passes with
  it on Docker Desktop for Windows.

---

## [1.14.8] - 2026-10-15

In-app updates work one after another.

### Fixed

- **A second in-app update in a row failed.** After one successful in-app update, the next one
  stopped with "read /tmp/docker-compose.yml: is a directory", on any OS. The update recorded the
  compose file under a name that only existed inside its own helper, and the next update looked
  for it there. Updates now find the compose file where it really is, and record it there.

  **If an in-app update has already failed with "is a directory", update to 1.14.8 by hand once**:
  in your CITY_NET folder, `docker compose pull` and then `docker compose up -d`. If yours hasn't,
  the update button installs 1.14.8 as usual.

### Under the hood

- **The updater is tested on real Docker.** A new check builds the real server image, starts a
  throwaway install from the real `docker-compose.yml`, and runs two in-app updates in a row and
  dev builds on and off, checking the data survives each one. It runs on every pull request, and by
  hand on Windows before a release. It fails on the previous updater exactly as a real install did.

---

## [1.14.7] - 2026-10-15

In-app updates and LOOK FOR DEV BUILDS work on Windows.

### Fixed

- **CLICK TO UPDATE and LOOK FOR DEV BUILDS on Windows.** On a server running Docker Desktop for
  Windows, both failed: the app handed Docker your CITY_NET folder by its Windows name
  (`X:\CITY_NET`), and Docker reads the colon after the drive letter as a separator, so it
  refused. LOOK FOR DEV BUILDS said "The channel could not be changed. Nothing was switched." The app
  now gives Docker the same folder in a form it accepts (`/x/CITY_NET`). Linux and Mac servers are
  unchanged. Checked on Docker Desktop for Windows: the switch to dev builds, and an update
  restarting the stack on the same data.

  **If your server is on Windows, update to 1.14.7 by hand once**, since the update button in your
  current version is the part that's broken: in your CITY_NET folder, run
  `docker compose pull` and then `docker compose up -d`. After that, updates work from the app.

---

## [1.14.6] - 2026-10-14

Development builds, from inside the app.

### Added

- **LOOK FOR DEV BUILDS.** A box under "Check for update" in SYSTEM_INFO, for the main admin on a
  Docker install. Ticking it asks first, makes a copy of your database beside it
  (`city.db.before-dev-builds-<time>.bak`), and sets `IMAGE_TAG=dev` in `backend/.env` and in
  the `.env` beside `docker-compose.yml`, changing only that line. "Check for update" then offers
  the newest development build. Unticking sets it back to `latest`. Before this, it meant editing
  both files by hand and pulling from a terminal. Where the app can't change them (an install
  without the Docker socket), the box says which line to set by hand.

### Fixed

- **The compose file's note about development builds** no longer mentions a `DEV=true` setting
  that no longer exists; `IMAGE_TAG` alone chooses.

---

## [1.14.5] - 2026-10-02

Database backups stay out of the server image.

### Security

- **Database backups no longer go into a Docker image built from your own copy.** The server
  image left out the database itself, but not the copies beside it: `city.db.bak` and the
  backups made before a migration were built into an image made on your machine, and with them
  every account, sheet and bank. Those, and the backend's test files, are now left out. The
  images published to Docker Hub are built from the repository, which never held them, so they
  were never affected. Git now also ignores the before-migration backups.

---

## [1.14.4] - 2026-09-29

NPC sheets and hidden faces stay with the GM.

### Security

- **NPC sheets no longer go to every player.** The map list sent each player the whole
  sheet of every NPC linked to a token: stats, description, GM notes, everything. It now
  only goes to the GM, or someone the GM has given editing rights, who can open those
  sheets anyway. The GM's initiative rolls still read it.

- **A silhouetted NPC's face is actually hidden.** The silhouette was a filter on the
  player's own screen, with the real portrait one right-click away. Players now get no
  portrait at all for a silhouetted NPC, and the token window shows the token in its
  side's color instead. The GM still sees the silhouetted portrait.

- **Initiative no longer shows a silhouetted face.** Rolling enemies or friendlies, ADD TO
  INIT and ROLL INIT on an NPC sheet all put the portrait in the tracker, which every
  player sees. A silhouetted NPC now enters with the NPC marker instead.

- **The shop's old buy and sell messages are gone.** Since the cart, every purchase and
  sale goes through one checkout, but the server still answered the two older one-item
  messages. Nothing in the app sent them, yet they still moved money for anyone who sent
  one by hand. Their tests now run against the checkout, so every case they covered is
  still checked.

---

## [1.14.3] - 2026-09-29

Deleting a map-sized city.

### Fixed

- **Deleting after generating a huge city no longer crashes the server.** A city generated
  across the whole map could not be deleted: the server stopped with `SQLITE_FULL`, and every
  delete after that failed the same way. Large deletes now go through in pieces, still all or
  nothing, and a delete that fails reports an error instead of taking the server down.

- **The undo history no longer grows forever.** It kept a full copy of everything ever
  deleted, which is what filled the database. It now keeps the last 50 actions. A change too
  large to keep a copy of, like deleting or regenerating a whole city, is recorded as too large
  to undo: UNDO says so once, and the next UNDO reaches the change before it.

- **A database that already filled up recovers on restart.** Update and restart, and the
  oversized history is trimmed on boot. Nothing else in the database is touched.

- **Undoing a map-sized city generation works,** where it used to fail on the number of
  buildings.

---

## [1.14.2] - 2026-09-25

The shop, on the terminal layout, with a cart.

### Added

- **A cart in every shop.** + CART on the BUY or SELL list puts things in a **CART**
  folder, which blinks until you open it and shows how many things are in it. Open it and
  press CHECK OUT to buy and sell everything at once.

- **The cart is itemized.** Something bought twice is one line with ×2, and − / + / ✕ to
  change it. Each thing sold is its own line, shown as minus money. Installed cyberware
  says so on its line: it comes out with no surgery roll. CLEAR CART empties it. Closing
  the shop, or opening another one, starts a fresh cart.

- **One total, in words.** "YOU PAY 420cr" or "THE SHOP PAYS YOU 90cr", with your balance
  after. Your bank moves once, by the difference between what you buy and what you sell.

- **What you'd be carrying (CWN).** The cart shows your Readied and Stowed load after
  checkout, and turns red past your limit. It only stops the checkout when the
  encumbrance house rule is on.

- **A receipt.** After checking out, the cart shows a receipt: the shop, the date and
  time, what was bought and sold, the total, where the money went and your new balance.
  It goes away when you open BUY or SELL.

- **A filter on the SELL list,** like the one on BUY.

- **Windows behave like a desktop's.** The window in front is the focused one and keeps the
  solid title bar; the others dim to an outlined bar. Click anywhere in a window to bring it
  to the front. **Esc** closes the window in front, except while you are typing in a field.

- **Windows remember where you left them.** Each kind of window opens where you last dragged
  it, in your browser: every shop in one spot, every token window in another.

- **A boot screen.** Opening the app shows a BIOS-style self test typing out before the login
  window fades in. It shows once per browser tab, and the SKIP button in the corner skips it.
  If the page has been clicked, you hear the PC speaker's beep and the drive clicking as each
  line prints (browsers keep a page silent until it is clicked).

### Changed

- **The shop window looks like the building and token windows.** The building in the
  corner, BUY / SELL / CART down the left, and the shop line (type, lines, your balance)
  on top. The shelf tabs and the filter stay at the top of the list while it scrolls. The
  window is as tall as what it holds. Prices and ranges no longer wrap in the middle.

- **Checking out is all or nothing.** If any line can't go through, nothing is charged and
  nothing leaves your sheet, and the cart stays as it was. Short of credits with overdraft
  allowed, you're asked once for the whole cart whether to take debt or go negative. If a
  price changed while things sat in the cart, nothing is charged and the new total is
  shown to check out again.

- **BUY and SELL no longer charge or pay on their own.** Everything goes through the cart.

- **Every window has the solid title bar** the building, token and shop windows have: the
  theme's color with the window's name in black. The update notice matches.

- **Windows are named like programs:** SHOP.EXE · VIC'S ARMS, BANK.EXE, SHEET.EXE · GHOST,
  ID.EXE for a token, SITE.EXE for a building, and so on.

- **The startup sound plays as the login window appears,** after the boot, instead of on
  logging in. The ambient hum eases up slowly after the boot, or quickly on a refresh, and is
  a quarter quieter than before.

- **The login screen has the CRT scanlines** over it, like the rest of the app.

- **The version on the login screen sits below the THEMES button** instead of beside it,
  where it was starting to run into it.

### Fixed

- **Buying two of the same weapon at once can no longer put both in one row.** Bought
  things are placed one at a time after checkout, each seeing the one before.

- **A checkout the server never answers stops waiting after 15 seconds,** keeps your cart,
  and says to check your balance before trying again.

- **Moving the volume slider no longer restarts the ambient hum.** It changes its volume in
  place, and muting and unmuting pick it up where it was.

- **After a refresh, the hum starts on your first key press or click.** It used to stay
  silent until you muted and unmuted, and never started at all if you logged in with the
  keyboard. (Browsers keep a page silent until you touch it, Firefox on every load.)

- **A big balance change no longer flattens the bank's chart.** A 150,000cr sale used to
  jump the ticker by about 1,800 and squash every other candle into a line for a minute.
  Big changes now make a tall candle, and small ones still a small tick.

---

## [1.14.1] - 2026-09-25

The building and token windows, redone as terminals.

### Added

- **A new building window.** Clicking a building opens a terminal-style window: folders
  down the left, the open folder's text on the right, and the building in the top corner.
  **INFO** holds the description, headed with the shop type and district. **RESIDENTS**
  holds the NPC list. Switch folders by clicking or with the up and down arrow keys. The
  buttons along the bottom (SHOP, ENTER BATTLE MAP, BROADCAST PING and the rest) are the ones
  each viewer had before, and wrap onto a second row when there are many. Line breaks in a
  description or residents list are kept now, instead of running together.

- **The building, turning, in the corner of its window.** It's drawn from its own parts as a
  wireframe in your theme's color. If this machine can't draw 3D, the CITY_NET badge shows
  instead.

- **Building photos.** A GM can give a building a photo, and everyone then sees it in place
  of the turning building. Upload it in the admin edit view under BUILDING PHOTO.

- **GM notes on buildings.** A **GM NOTES** folder, visible only to the main admin, holds
  what the players shouldn't know. Players never receive the notes at all, and neither do
  players who have been granted editing rights. Edit them in the folder itself, or in the
  admin edit view.

- **UPDATE_DATA_POINT saves the photo and GM notes too.** In the admin edit view, choosing a
  photo, removing one or typing notes is saved along with the rest of the building. If any of
  it fails, the alert says what failed instead of CHANGES_SAVED.

- **A new token window.** Clicking a token opens the same terminal-style window, with the
  portrait (or a token in its side's color) in the corner. **INFO** is headed with the
  player's name and starts with their handle and role. **HEALTH** is where health lives now.
  The buttons along the bottom are the ones each viewer had before.

- **HEALTH on your own token, and on any token for the GM:** the numbers, HEAL, DAMAGE,
  TEMP HP, the injury map and STIM_HEAL in CWN, under a live heart monitor. The GM also gets
  MAX HP, the token's AC or DV to edit, and ADD TO INIT for an NPC without a sheet.

- **HEALTH on anyone else's token is a picture, not numbers.** A live heart monitor that
  beats, changes color as they get hurt and flatlines when they go down, plus the injury
  map. Temp HP shows as a shield, and Shadowrun stun as a bar, with no figures.

- **QUICK ACTIONS on your own token.** Your AC or DV, and rolls straight off your sheet
  without opening it: CWN's saves, CP:R's stats, Shadowrun's initiative and composure, and
  a skill picker for every system. They are the sheet's own rolls, with the same penalties,
  and land in the dice tray.

- **GM notes on NPC tokens.** The same **GM NOTES** folder buildings have, on enemy and
  friendly tokens, for the main admin only.

### Changed

- **Clicking another player's token opens its window.** It used to open a separate health
  window. Now it is the token window, with INFO and HEALTH, the same as an NPC.

- **HIT_POINTS opens the token window on HEALTH.** A player gets their own token. A player
  who hasn't placed one gets a CREATE HEALTH RECORD button there. The GM gets the selected
  token. The sheet's linked HP field goes to the same place.

- **The token's remove button says REMOVE_MY_TOKEN or REMOVE_TOKEN,** like the sidebar,
  instead of PURGE_DATA_POINT.

- **Saved maps carry the GM notes.** Loading a map brings back the notes written for its
  buildings, and never leaves one map's notes on another map's buildings.

### Removed

- **The token window's ID and COMBAT tabs.** Handle and role moved to INFO. An attack you
  are setting up shows as a line above the buttons. The last attack's result is no longer
  repeated there: the dice tray and the map already show it.

- **The UPDATE_HEALTH and CHECK_HEALTH buttons, and the separate HIT_POINTS and health
  windows.** All of it is the token window's HEALTH folder now.

### Fixed

- **Loading a saved map lost every building's shop type and buy-back rate.** It also lost
  their AC, sidewalk and signage settings, and whether they were hidden. A loaded map now
  brings back everything each building was saved with.

- **Undoing a building delete brought it back without those settings too.** It now restores
  everything the building had, and its GM notes are still there.

---

## [1.14.0] - 2026-09-24

Shops open in every game system.

### Added

- **Shops work in Cyberpunk RED, Shadowrun and generic games.** Building types, the
  buy-back rate and SHOP_CATALOGUES are now available in every system. Outside Cities
  Without Number a shop sells only what its GM uploads; the CWN book's items stay in CWN.

  Bought items land in that game's own sheet rows. A Cyberpunk RED gun keeps its ROF, and a
  Shadowrun gun gets its DV and AR. Cyberware goes into the cyberware table on sheets that
  have one (CWN and Cyberpunk RED) and into the inventory on those that do not. A purchase
  with nowhere to go, such as a full weapon rack, is refused before any money moves. Selling
  clears exactly what that sheet's row holds, so nothing is left half-sold.

- **Shop names that fit the game.** A Ripperdoc is a **Street Doc** in Shadowrun and a
  **Cyber Clinic** in generic games, and outside CWN "Operator Gear" is just **Gear**. The
  building types themselves are the same everywhere, so shops stay where they are when you
  switch systems.

- **A new shop tells the GM how to stock it.** Set a building to a shop that has nothing to
  sell and the edit window lists the steps: open SHOP_CATALOGUES (an **OPEN IT** button
  goes straight there), download the example, fill in the sections this shop sells, then
  upload it or type the lines into the box, preview and save. It shows the exact header line
  for that shop's section in your game. A GM opening an empty shop sees the same steps; a
  player is told the GM adds the stock.

### Changed

- **The buy-back rate says "shelf price" outside CWN.** It read "% of book price" in every
  game, and only CWN has a book. The SELL tab says the same.

- **An empty shelf says so.** It used to read NOTHING MATCHES THAT, as if a filter had
  found nothing. It now says the shelves are empty and that the GM adds stock in
  SHOP_CATALOGUES.

### Fixed

- **Players never saw the items a GM uploaded after loading the page.** The window asked
  for them before the player had signed in, the server ignored the request, and nothing
  asked again. In CWN the built-in items hid it; in any other game every shop looked empty.
  They are now sent as soon as a player signs in.

- **Selling a CWN vehicle left half of it on the sheet.** The sale cleared mount columns a
  vehicle does not have and missed the ones it does, along with its fittings. Selling now
  clears exactly the fields the sheet draws for that row, read from the sheet itself.

---

## [1.13.0] - 2026-09-24

Shops that take your money, and buy your old gear back.

### Added

- **Every priced table in the Cities Without Number book now has a storefront.** Armor
  (p53) and Common Operator Gear (p50) had never been transcribed at all, and now are. Two
  new shop types sell them, the **Armorer** and the **General Store**. The **Garage**
  sells vehicles, fittings and vehicle weapons, and the gun shop and armorer sell the mods
  that go on what they stock. A shop that carries more than one table shows a tab for each.

- **Buying charges your bank account.** What you buy only turns up on your sheet once the
  payment has gone through. The price comes from the server rather than your screen, so the
  number you see is the number you pay. Each shop shows your balance, in red when it is
  below zero, with any debt beside it.

- **New house rule: BUY WITH MONEY YOU DO NOT HAVE.** It is off by default, which refuses a
  purchase you cannot afford. With it on, you are asked how to cover the shortfall: **take
  debt**, **go negative**, or **cancel**. Nothing penalises a negative balance
  automatically; that is left to the GM. The rule applies to every game system.

- **Selling.** The SELL tab lists what you own that this shop deals in: a gun shop buys
  guns, a ripperdoc buys chrome. Add things to a sell list, check the total, and confirm
  once. What you sell leaves your sheet, the money reaches your bank, and a line vanishes
  when you sell the last of it. It covers inventory, weapons (carried or stashed),
  vehicles, and cyberware.

  **Selling installed cyberware warns you first.** The book calls for surgery and a
  complications roll to take chrome out, and CITY_NET does not model either. So an
  installed piece is flagged on its row, in the confirmation and on the receipt, with a
  reminder to square the surgery with your GM. **KEEP IMPLANTS** takes the installed pieces
  off the list and leaves the rest of the sale alone. If you own a spare boxed piece and an
  installed one, selling one sells the spare.

  Items no catalogue recognises, such as renamed rows, homebrew and quest items, sell for
  nothing, and the GM settles up directly.

- **Buy-back rate.** What a shop pays for second-hand goods, as a percentage of the book
  price. Set it for the whole game in the GAME tab under AWARD_EXPERIENCE (45% by default).
  Give a single shop its own rate where you set its building type. Leave that box blank to
  use the global rate; setting it to 0 makes a shop that buys nothing.

- **GMs can add their own items to the shops.** SHOP_CATALOGUES, in the GAME tab under the
  buy-back rate, opens a window where you can:
  - download an **example** file shaped for your game system, with a few real rows to copy
  - download the **current list** of everything already on sale
  - paste a table or upload a file, then **preview** it: rows read, problems by line
    number, and anything that would replace a built-in price
  - save it

  Your items are **added** to the ones that come with the app and never replace them. A
  row with the same name as a built-in item house-rules that one price, and the preview
  says so first. In the downloaded current list, the built-in rows are commented out with
  #, so uploading it again unchanged changes nothing. Delete a row's # to override it.
  CSV, tab-separated and JSON are all accepted, and so are names containing commas, Excel's
  semicolons and a leading byte-order mark.

### Changed

- **Dropdowns across the whole app now match your theme.** Every one of them was drawing
  the browser's own grey control. Now they follow whichever of the seven themes you use.

- **Shop notices say where a purchase lands, not that BUY costs money.** For example: a
  weapon goes into a weapon slot stowed, an augment arrives owned but not installed, and
  armor goes into your inventory without changing your AC. The line only turns amber when
  something is actually wrong.

- **Shops are still Cities Without Number only, on purpose.** Uploaded catalogues work for
  any system. Buying and selling, though, still assume a CWN sheet: a Cyberpunk RED weapon
  would be written with the wrong fields and lose its ROF. The note at the shop gate says
  what has to change before it opens to the other systems.

### Fixed

- **Anyone connected could move money in anybody's bank account.** Withdrawing, borrowing
  and paying off debt all acted on whichever account name arrived with the request, and
  nothing checked that the sender owned it. Each now acts only on the signed-in player's own
  account. Nothing changes for legitimate use, because the bank window only ever asked about
  your own account.

- **Selling updated only the window you sold from.** If your sheet was also open in its own
  browser tab, that tab kept showing the item you had sold. It now updates everywhere.

---

## [1.12.1] - 2026-09-17

A structure now saves at the angle you actually turned it to.

### Fixed

- **Rotating a structure on more than one axis saved the wrong angle.** Tilt a building and
  spin it, save, and it came back facing somewhere you never put it. Measured at just over
  22 degrees out for a moderate turn.

  Rotations are stored as three numbers, and three numbers only describe an orientation
  alongside the order they are applied in. Everything that draws a structure reads them in
  one order; the editor was writing them in another, so the same figures meant a different
  facing. Saving now goes through the orientation itself rather than the three numbers, so
  what is written is what will be read.

  **Turning a building on its vertical axis alone was always correct**, which is why this
  went unnoticed: it is what almost everyone does, and it is the one case where the two
  orders cannot disagree.

  **Structures you have already placed are left exactly as they are.** They keep their
  stored numbers and draw precisely as they do today. Rewriting them would have quietly
  rotated whole cities on a guess about what was originally meant. Re-saving a structure
  corrects it, so a building that has always looked slightly wrong can be nudged and saved
  to put it right.

### Changed

- **The test suite now catches a whole class of break before it reaches CI.** A frontend
  test may borrow a backend module - that is how the rules stay mirrored in both languages -
  but the frontend installs only its own dependencies, so borrowing one that needs an extra
  package passes locally and fails the build. That is now checked, naming the file and the
  package rather than failing somewhere confusing half an hour later.

---

## [1.12.0] - 2026-09-15

Cities Without Number, finished. Every gap the rulebook audit found is closed: armor that
actually soaks, the two Armor Classes the book prints, three tables of modifications, a
countable inventory, encumbrance, experience, the drug table, skillplugs — and an import
form that finally asks for all of it.

**Nothing on an existing sheet changes meaning.** Every new field is blank on sheets
written before it, and blank keeps reading the way it always did: a weapon with no Melee AC
defends at its ranged value, a weapon nobody has filed as Readied or Stowed is neither, and
an armor with no Damage Soak soaks nothing. Two free-text boxes are retired rather than
deleted — see *Changed*.

### Added

- **Armor soaks damage before you do.** The book's Damage Soak column was printed on every
  armor and modelled nowhere, so an armored character was over-damaged on every hit — up to
  15 points a scene in a heavy suit. Damage now comes off the soak first, with a REFILL
  button on the pool, because only the table knows when a scene ends.

- **Armor has two Armor Classes, because the book gives it two.** A War Harness is 13
  against ranged and 14 against melee. The sheet had one number and wrote it to both, so
  whenever they differed one of your defences was wrong and the app was deciding hits with
  it. Shields split the same way.

- **Three tables of modifications, all applied rather than printed.** All 11 armor mods and
  13 weapon mods (p58-59), and all 10 cyberware mods (p71) fitted per implant. Everything is
  overlaid when a roll is made and never written into the sheet, so taking a mod off gives
  back exactly what it gave. The +3 ceiling on hit and damage is enforced, and the line
  under each list says when you are over it and what will actually be rolled.

- **Weapons have their own attribute, and body weaponry is a weapon.** Str, Dex, Str/Dex,
  Wis or none, with a pair taking whichever is better at the time. Cyber blades carried a
  name and a strain cost and no stats, so a character who had paid for them attacked as if
  they had not; they now appear in the attack picker with the damage and skill they will
  really roll.

- **A character's Move rate is worked out and shown.** The book does not derive Move from an
  attribute, which is worth saying because everyone assumes it does — it is a flat 10m, and
  exactly one implant adds to it.

- **Experience, and a way to hand it out.** An EXP bar under the HP bar, filling from what
  this level cost toward the next. AWARD_EXPERIENCE in the admin panel gives points per
  character rather than splitting a pot, since dividing experience would mean a full party
  earned less each than a pair. The advancement rate is a house rule, not a per-character
  field: one table advances at one pace.

- **Encumbrance, counted always and charged only where asked.** A READIED/STOWED line at the
  top of GEAR on every sheet, and a house rule — off by default — that turns the Move
  penalty on. The book is explicit that these rules are optional, so the count is shown
  either way.

- **A countable inventory, on every system.** Structured rows with quantities, replacing the
  free-text Gear box that could describe ammunition but never add it up. Cities Without
  Number gets an Encumbrance column and the book's bundling rule, so six stims cost 2 rather
  than 6.

- **Weapons come from the catalogue, with a stash for what you are not carrying.** 32
  weapons with their real damage, trauma, shock and Encumbrance. The stash holds what you
  own but have not got on you: no Encumbrance, a location note, and one move each way.

- **Shops sell things.** The gun shop stocks weapons and the clinic stocks the drug table —
  no charging, the same way the ripperdoc works. Sortable headers, an OWNED column that
  reads your sheet, and a refusal that says why when a weapon will not fit.

- **The whole pharmaceutical table (p60-61), and the three drugs that change a roll.**
  Boneshaker, Olympus and Avalanche are modelled; the other thirteen carry the book's own
  sentence for the table to rule on. Doses are inventory rows, CONSUME is on the row, and
  what is running sits in the sheet header where it follows you onto every tab. Multiple
  drugs take the highest bonus and pay every price, which is the book's own disincentive.

- **Skillplugs (p64), and the price the book attaches to them.** A plug grants a skill while
  it is loaded, taken as the better of the plug and what you earned. The cost is enforced:
  the worst the dice can do becomes an automatic failure no reroll can save, and the jack
  locks up for the scene. Each plug past the first widens that band.

- **Languages, and the allowance that pays for them.** Thirty-four real languages grouped by
  region, plus typed entry — the two a character starts with are their city's tongue and
  their enclave's, both invented per campaign, so no fixed list could ever hold them.

- **Import a Characters Without Number export** (characterswithoutnumber.app). An additional
  way in, beside the fillable PDF, the Companion code and a pasted stat block — none of
  which change. Brings attributes, skills, weapons, chrome and inventory; hit points, AC and
  cash live elsewhere in this app and are reported rather than written.

### Changed

- **The downloadable import form now asks for what the sheet holds.** It went from 103 boxes
  to 332, and two of the gaps were much older than this release: it had never printed a
  SKILLS section at all — nineteen skills, no boxes, while the importer had understood every
  one of them since it was written — and it offered four weapon rows for a sheet that holds
  six. Both now come from the same source the rest of the app uses, so neither can fall
  behind again.

- **Two free-text boxes are retired rather than deleted.** The Gear box and, on Cities
  Without Number, Weapon Notes. Both still show whatever was typed into them and disappear
  once emptied, so nothing is lost and nobody new is handed a box that something else
  replaced. The importer and the printed form still accept both.

- **A raised attribute moves everything hanging off it.** Modifiers, saving throws, the
  System Strain maximum and every skill that keys off it.

### Fixed

- **Derived fields were computed when a sheet was saved and never when it was read**, so a
  sheet last saved before a field existed carried nothing for it — and an empty number reads
  as 0, which is a wrong answer rather than an absent one. Every character read MOVE 0.

- **No number field on any sheet could be given a negative by typing.** Every system, every
  sheet; it only surfaced on MOVE MOD, where negatives are the point.

- **A Cities Without Number rule was discounting Cyberpunk RED's Humanity Loss.** One
  system's table had reached another's numbers.

- **Installing cyberware charged the undiscounted strain**, so a piece the sheet had just
  said there was room for was refused.

- **The test suite failed about one run in three under load, somewhere unrelated to whatever
  was being changed.** Fourteen files slept a fixed number of milliseconds waiting for
  database work and then asserted. They now wait for the work itself, which is both correct
  and faster.

---

## [1.11.6] - 2026-09-02

A clearer way to put buildings in districts, and friendly NPCs a GM can let players move.

**Existing districts are untouched.** Nothing about this release changes what is already in your database: the districts you have, their colors, and every building assigned to one all come across as they are. The only schema change is a new column for NPC control, which is empty on every existing token and means "admin only" — exactly how they behaved before.

### Added

- **Districts have an ASSIGN button of their own.** Creating a district and choosing what goes in it used to be the same screen, so it was never clear which you were doing. They are separate now: ASSIGN picks structures on the map, EDIT changes the district itself. The list explains the flow and shows how many structures each district holds.

- **Districts can be renamed and recolored.** Neither was possible before — the only route was delete and recreate, which dropped every assignment. Both carry the buildings with them, and a rename onto a name another district already uses is refused rather than quietly merging the two.

- **The edit screen lists what is in the district.** Each structure by name, with its own REMOVE. A building with no name of its own shows the label the rest of the panel gives it rather than a blank row, and hovering one lights it up on the map so you can see what you are about to take out. The list stops at five and scrolls, so the controls under it stay on screen.

- **A GM can give players control of a friendly NPC.** Specific players, everyone, or both, set from the NPC's own panel while placing it or any time after. The GM never loses control: this shares a token rather than handing it over. Friendly NPCs only — enemies stay with the GM.

### Changed

- **Assigning structures to a district only ever adds.** Saving used to clear the whole district and re-add whatever was selected, so the selection *was* the district and a stale one silently unassigned buildings with nothing to undo from. Only the structures you picked are touched. One already in another district moves, and the panel says how many will before you save.

- **Deleting a district says what it will cost.** The confirmation names how many structures will be left with no district.

---

## [1.11.5] - 2026-08-30

Cyberware for Cities Without Number, shops on the map, and two fixes to the initiative tracker.

### Added

- **Cities Without Number has cyberware.** The section was a single free-text box; it is now the same rows and body diagram Cyberpunk RED has, with the book's five install types, System Strain per piece, price and concealment. The old notes box is kept as a section of its own, so anything already typed there is still on the sheet.

- **All sixty implants from the book, as a catalogue.** Adding a piece no longer means copying six fields off a page: pick it from the list and the form fills itself, modifiers included. Everything stays editable, because a piece can be salvaged or house-ruled and the book entry is a starting point rather than a contract.

- **Buildings can be shops.** An admin gives a building a type, and the ones that trade get a SHOP button in its info window. BUY puts a piece on your sheet as an unplaced row and stops there: no money moves and no stock is kept yet, which the window says out loud. Buying and selling are separate tabs, since selling reads what you are carrying rather than what the shop stocks.

- **An END button on every combat in the initiative menu.** Combats running elsewhere on the map can be closed from the list without navigating to them first. A combat spanning several scenes ends everywhere in one press.

- **Trauma Target and the System Strain maximum are now worked out for you.** Trauma Target is 6 plus your armor's mod, and cyberware raises it further. The strain maximum is your CON plus a LIFESTYLE modifier, which the book sets by where a character lives.

### Changed

- **Reordering the turn order no longer drags the current turn along with the character.** Moving whoever is up next used to carry their turn down the list with them, so nobody else advanced. The turn now belongs to the position: move yourself down the order and whoever takes your place inherits it.

- **Installing cyberware is refused when it would exceed your System Strain.** The book allows as much chrome as your maximum strain covers, and nothing was checking. The refusal says what the piece needs and how much you have free. Owning a piece still costs nothing; only fitting it does.

- **A raised attribute now moves everything that hangs off it.** Cities Without Number rolls skills off attribute modifiers rather than the attributes themselves, so an implant that raised DEX and stopped there changed no Dex roll. Modifiers, saves and the strain maximum now follow.

### Fixed

- **Cyberware effects reached only some of what the book gives them.** Modifiers were read from each implant's one-line summary, where the descriptions beside them carry the actual numbers - the Aesthetic Augmentation Suite says only "Cha bonus" in the table and "a Charisma score of 14" in its description. Ten pieces gained the effects they always should have had.

---

## [1.11.4] - 2026-08-28

Stronger Secure Mode.

### Changed

- **Secure Mode checks accounts more strictly when a connection joins.** The account check now runs against fully verified credentials rather than partly trusting what the connecting client says about itself, so it holds in cases where it previously could be sidestepped. Recommended for anyone running with Secure Mode on. Nothing changes day to day: admins, approved players and temporary admin access all work exactly as before, and servers running with Secure Mode off are unaffected.

---

## [1.11.3] - 2026-08-28

Security patch for the realtime connection.

### Fixed

- **A player could exhaust the server's memory through the realtime connection.** The websocket library underneath Socket.IO mishandled floods of very small message fragments, so anyone able to open a connection could push the server into swapping or an out-of-memory kill. Nothing about how the connection behaves has changed, and a browser tab left open across the update reconnects on its own.

### Changed

- **The realtime stack moved to patched releases.** `engine.io`, `socket.io-adapter` and `socket.io-parser` on the server, `engine.io-client` and `socket.io-parser` in the browser, all patch-level and all still speaking the same protocol version. Only the lockfiles changed; no dependency was added, removed, or moved to a new major.

---

## [1.11.2] - 2026-08-27

Custom signs.

### Fixed

- **The move and rotate gizmo works on every sign, not just the last one added.** Selecting an earlier sign left it with no gizmo at all, so the only sign you could reposition was the newest one. Every sign was reporting itself to the same slot on each selection change, and the ones later in the list overwrote the one you had actually picked.

- **Structures stay put while you are editing signs.** Clicking near a sign no longer selects the building behind it and swaps the panel out mid-edit. Signs hang flat against whatever is behind them, so aiming at one and catching the structure underneath was easy.

### Changed

- **Signs live in their own module.** The meshes, the procedural signage, the editor and the state behind placing them were spread across three files including a 2500-line one; they are together now, in the same shape the initiative tracker uses. Nothing about how signs are stored or loaded changed, so signs already placed are exactly where they were.

---

## [1.11.1] - 2026-08-27

The themes, reaching the parts they were missing.

### Fixed

- **Structures stay put while you are editing signs.** Clicking near a sign no longer selects the building behind it and swaps the panel out mid-edit. Signs hang flat against whatever is behind them, so aiming at one and hitting the structure underneath was easy.

- **The move and rotate gizmo works on every sign, not just the last one added.** Selecting an earlier sign left it with no gizmo at all, so the only sign you could reposition was the newest. Every sign was reporting itself to the same slot on each selection change, and the ones later in the list overwrote the one you had actually picked.

- **Themes reach the text that was only inheriting a colour.** Labels, headings and the readouts beside sliders stayed green on every theme while the values next to them changed. The base text colour was set on `body`, which sits outside the element the theme class is on, so it always resolved to the default green. Anything that set its own colour was already fine, which is why half of each line themed and half did not.

- **A new Vaporwave.** Cream, two pinks and a purple, over a ground that drifts toward indigo as it darkens rather than staying the same magenta — which is what stops the pinks sinking into it. Alerts moved with it: the cream is a yellow, so the old amber warning would have read as ordinary text.

- **Input boxes, panels and tabs stop being green-tinted.** Every translucent surface in the app was a fixed green wash, so a text box on Crimson sat on a green ground and the selected tab glowed green whatever theme was on. They take the theme's own dark ground now: red on Crimson, purple on Vaporwave, blue on Ocean.

  Modal backdrops are untouched. Those are a neutral black scrim by design rather than a tint that got missed.

- **Checkboxes and sliders take the theme's colour.** All thirty-nine of them drew in the browser's own blue, which belonged to no theme.

- **Danger and warning are real colours now, tuned per theme.** The palette had neither, while the code asked for `--danger` and fell through to a hardcoded red every time.

  Two themes needed them moved rather than merely defined. Crimson's own text colour is the exact red the code used for danger, and Solar's is the exact amber it used for warning — so on those themes a warning has been rendering the same colour as ordinary text, invisible as a warning rather than merely off-theme.

---

## [1.11.0] - 2026-08-27

Cyberware, as something you can actually see.

### Added

- **An augmentation window.** A body diagram with your chrome arranged around it, wired to where each piece is installed: eyes, ears, neural link, arms, legs, and the categories that are not a place — Internal, External, Fashionware, Borgware. Open it from the CYBERWARE section of the GEAR tab.

  Underneath is the same list as a table you can sort by name, type, humanity loss or price. Two views because the questions differ: what is in my left arm is a diagram question, and what am I running and what did it cost is a table question. No single ordering answers both.

- **Say what a piece is without saying where it goes.** The TYPE column in the table is a picker, so an imported piece can be marked a Cyberleg while you decide which leg. Those are two decisions and only the second one needs the diagram — and since an import carries no install location, every piece arrived Unfiled with no way to describe itself until someone dropped it on a limb.

  Once typed, it is offered first when you press + on a matching body part, instead of the list guessing from its name.

- **Put chrome you already have into a place on the body.** Pressing + on an arm asks what to put there before offering a blank form, listing everything not yet placed — with the pieces whose names read like a match for that spot first, and marked. It is a suggestion rather than a decision: an imported piece knows only its name, so nothing files itself into the wrong arm on the strength of a word.

- **Taking a piece out again.** Each entry in a body part has a − beside it that unplaces the piece without deleting it, so it goes back to the unplaced list and can be filed somewhere else. Deleting it outright is the × in the table — uninstalling chrome and never having owned it are different things.

- **Cyberware you can add by hand.** Name, install type, humanity loss, price in eddies, and what it does. Adding from a panel fills the location in for you.

  It never asks which side. The same cybereye fits either socket, so left or right is a fact about where you install it rather than about the piece — you answer it by pressing + on the arm you mean. A paired piece added from the general form waits in the unplaced list until you put it somewhere.

- **Your chrome reaches your numbers.** A Cyberpunk RED sheet counts its equipped cyberware: a skill of 3 with a +2 augment reads 5 on the page, with a badge saying so and a tooltip naming the piece responsible. The same total is what the dice use — the server applies it when it resolves the roll, and it appears in the breakdown as its own line rather than hiding inside a stat.

  The number you typed is still the number stored. Nothing is written back into your stats: take the chrome out and the stat is what it always was, and no amount of saving compounds the bonus.

  Two things worth knowing. A piece that sets a value is applied before pieces that adjust one, so setting COOL to 3 and adding 2 leaves 5 — the other order would let an augment do nothing at all. And an augment naming something this sheet has no field for is reported rather than silently ignored; the Companion's "Combat #" is the one that comes up.

  Cyberpunk RED only for now. The other systems record modifiers but do not apply them.

- **What a piece actually does, in numbers.** A modifier is a stat, a skill or a roll type, and an amount — `+6 Business`, `+2 Initiative` — and a piece can carry as many as it needs. Setting a value is kept separate from adjusting one, since `+3 Cool` and `Cool = 3` are different claims, and the table shows them differently.

  You pick what it changes and then pick the thing itself from a list of **your system's** stats and skills, read off the character sheet rather than typed in. A Cyberpunk character is offered Cyberpunk skills and a Shadowrun character Shadowrun ones, and the amount column says BY or TO depending on which you chose.

  **These come across from a Companion import.** They are the one mechanically real thing an export carries: the descriptions arrive blank because the Companion draws its flavour text from its own catalogue, but a modifier is something you typed into your own character, so it is really there and it comes with you.

- **Your chrome is on the sheet properly now.** It was a single line of free text. It is a list, and the number of pieces is a property of your character rather than a number chosen in advance — a full borg does not run out of rows.

- **The printed import form has a cyberware table**, twelve lines with the same columns. Paper has to stop somewhere; the app does not.

### Fixed

- **Importing a character brought back none of its cyberware.** A character with eight pieces of chrome imported zero. Every entry in a Companion export leaves the name blank and puts the identity in a `type` field, and the import read the name — so it found eight blanks and dropped them all.

  It now reads what the pieces actually are, **and brings the humanity cost across with them**, which was going to be typed in by hand.

  Two things the export has never carried, so neither can come across: where a piece is installed, and its description. The Companion shows that flavour text from its own catalogue rather than storing it on your character, so the fields arrive empty. Anything you typed there yourself does come through. Imported pieces are marked as not yet placed rather than being guessed into an arm.

- **Generated Cyberpunk RED NPCs come with chrome.** GENERATE_SHEET fits cyberware to the tier — nothing on a mook, a piece or two on a skilled, a full set on an elite — already installed on the body rather than waiting to be placed. It is this app's kit, like the weapon rows, not a catalogue.

  Humanity pays for it, and current EMP follows from Humanity the way it does on every save, so a generated sheet does not claim full Humanity beside four implants.

- **A note modifier, for what the app cannot work out for you.** Some chrome does something the sheet has no field for and no dice to roll. Written into the effect paragraph it gets missed at the table; as a modifier it is a chip everyone can see — `Quickhack DV 10`.

  You type both the label and the number, and the app never applies either. It is marked out from the modifiers that do change your rolls: dashed border, plain colour, and a tooltip saying so.

- **Edit anything on the cyberware list.** A pencil beside each piece opens it in the form with everything filled in — name, type, humanity, price, effect and modifiers — so a mistyped name or a wrong effect can be corrected without deleting the piece and building it again. It keeps its place in the list and stays installed where it was.

- **TOKEN_PROTOCOLS is now CHARACTER_CONTROLS.** The panel stopped being about the token a while ago: alongside placing and colouring it, it holds the character sheet, vehicles, enemy vehicles, health and armour. The name now says what it governs.

- **Setting a type no longer installs the piece.** Naming something a Cyberleg in the list says what it is; it does not fit it. It stays in the unplaced list and is offered first when you press + on a matching body part, which is what naming the type is for. Fitting still happens on the diagram, which is the only place that knows where things go.

  This was most visible on the types with no left or right — marking something Fashionware installed it on the spot, and there was no way to own a piece you had not fitted yet.

- **Taking a piece out no longer forgets what it is.** Unplacing a Cybereye left it with no type at all, so putting it back meant saying it was a Cybereye a second time. It now keeps its type and gives up only its side, which is the state a piece is in before anyone has chosen a socket.

- **The TYPE column shows the type, not the placement.** Installing a Cybereye in the left eye made that column read "Cybereye L", which looked like installing it had rewritten the type you set. Which eye it is in is a fact about the body, and the diagram is where the body is.

- **Cyberware reaches your initiative.** A cyberarm that raises REF now raises what you roll for turn order, and a piece whose modifier targets Initiative adds to it directly. Both previously showed on the sheet and reached every other roll while initiative alone read the unmodified stat. The chrome is named in the breakdown rather than folded into REF, so the number is explainable.

- **A modifier on Language (Streetslang) no longer lands on Language (Other).** The two skills differ only inside the brackets, and the name matching stripped every bracket in order to cope with the "(x2)" that marks a double-cost skill. Only the cost marker comes off now.

  Found by testing every stat and skill the picker offers rather than one of each — the two Language skills were the only pair that collided, and nothing about the symptom would have pointed at the cause.

- **Cyberware only changes your numbers once it is actually installed.** A piece you own but have not placed on the body no longer modifies a stat or a skill. The sheet was reading "0 INSTALLED" beside a stat one of those pieces had rewritten, which is the same fact contradicting itself — and since every import arrives unplaced, importing a character used to change their stats before anyone had said where anything went.

  Placed means placed: a piece typed as a Cyberleg but in neither leg is owned, not installed.

- **The sheet's cyberware summary counts what is installed**, not everything on the list. It read "8 INSTALLED" over a body diagram with nothing on it.

- **The cyberware table's scrollbar matches the app, and keeps off the row buttons.** That list scrolls itself rather than through the window around it, so it was drawing the browser's own scrollbar over the column holding the edit and remove buttons.

- **The character sheet's scrollbar stops covering the corner of a text box.** The resize grip on a description or notes field sat four pixels from the bar, so reaching for it caught the bar instead. There is proper room now, and the gutter is reserved whether the sheet is scrolling or not, so the layout no longer shifts the moment a tab grows past the window.

  The sheet body scrolls itself rather than through the window around it, which is also why it had been drawing the browser's own scrollbar instead of the thin green one everything else uses. It matches now.

- **An edit made just before closing a sheet is no longer lost.** Every change waits 400ms before being sent, so that typing is one save rather than one per keystroke. Closing the sheet inside that window used to discard whatever was waiting — the change was on screen and in local state and never reached the server, so it came back on the next load.

  It showed up as removing a piece of cyberware not sticking while adding one did: adding means typing, which always outlasts the delay, but removing is a single click and people close the window straight after. It applied to any field, not just cyberware.

### Changed

- **Existing cyberware text becomes rows.** Anything already written in the old box is read into the list on first start, one piece per comma. A parenthetical stays with its piece, so "Cybereye (Low Light)" is one entry rather than two. The original text is kept rather than deleted, in case the split read your notes badly.

---

## [1.10.1] - 2026-08-22

One sheet, two people writing to it.

### Fixed

- **A change to a character sheet could be silently undone by another change landing at the same moment.** A sheet is stored as one block of data, so altering a single field means reading the whole sheet, changing that field, and writing the whole sheet back. Twenty-two places did that, and nothing stopped two of them overlapping — so the second one wrote a version of the sheet built before the first one's change existed, and that change simply vanished. No error, no warning: the hit points come back.

  Two different players were never at risk, since each write only ever touched that player's own row. The problem was **one sheet with two writers**, which is an ordinary moment at a table: a GM applying damage while that player edits their gear, an automatic effect landing mid-edit, someone with their sheet open in two tabs.

  Every writer now takes a turn per sheet. Nothing is rejected and nothing needs retrying — the second one simply reads after the first has finished, so both changes survive. Writers to *different* sheets never wait on each other.

- **Anything counted relative to its current value could come out wrong, not just missing.** Spending LUCK, mage effort, system strain, the stun track and Edge grants were all computed from a copy of the sheet read earlier, so spending three LUCK while something else wrote the sheet could hand it back. These are now worked out against what the sheet actually says at the moment of the write. Two Edge grants arriving together are +2.

- **Damage to a vehicle could stop counting when two hits landed together.** Both worked out the new hull value from the figure they read before writing, so both subtracted from the same starting number and one of them did nothing. Hull damage, stun drain and vehicle HP are now worked out as the write happens, so simultaneous hits add up.

- **A death save discarded five seconds of edits.** The sheet was read, then the write waited out the client's dice animation before writing the whole sheet back — so anything changed while the dice were rolling was thrown away, at exactly the moment a table is busiest. Only the penalty is written now.

- **Importing a sheet could turn a player out of their vehicle.** An import deliberately carries your seat across a replace, but it carried the version read before the import started — so being seated during the import undid it. Read at write time now.

- **A table-wide LUCK or Edge reset, or a CWN rest, could wipe an edit made while it ran.** These scan every sheet and then write them all, so on a table of six the last write was built from a scan that had already gone stale. The scan now decides only who is affected; each value is worked out as its sheet is written.

---

## [1.10.0] - 2026-08-22

Animated battle maps, and the second half of the security pass.

Two pieces of work that ended up in one release because they met in the same place: making animated maps usable meant reworking how uploads are stored and checked, which is where the security pass was already headed. Where 1.9.4 covered what the server says to the outside world, this covers what it does with the Docker socket and with files people give it.

### Added

- **A battle map can be a looping video.** Drop in a `.webm`, `.mp4` or `.m4v` and it plays under the tokens — rain on the pavement, a flickering neon sign, water moving under a walkway. The animated map packs people buy work as they are; there is nothing to convert and nothing to configure.

  **Maps can be up to 250MB now, raised from 25MB.** An animated map is a video, and the loops people buy routinely run past the old ceiling — which would have made this feature something you could only use with files small enough not to be worth animating. The server writes uploads straight to disk rather than holding them in memory while it works, so a large map costs storage rather than a chunk of your server's RAM, and identical maps are stored once however many locations use them.

  It loops, and it is silent — every browser refuses to start a video with sound on its own, and a map that will not move until somebody clicks looks broken rather than deliberate. Playback stops while the tab is hidden, so a session left open overnight is not quietly decoding video at your laptop.

  Still maps take exactly the path they always did. Nothing about an existing map changes.

### Security

- **Pressing Update twice started two updates.** Nothing checked whether one was already running, so a double-click — or an impatient second press while the first was still pulling — ran two image pulls and then launched two privileged helper containers against the same stack, each recreating the containers the other was recreating. A second press is now refused with "an update is already running" rather than honoured. It is not a queue: two updates are not twice an update, and the run in flight is left alone to finish.

  A second press also used to wipe the first run's error before you had read it, so a failed update could quietly go back to looking healthy.

- **The update status page was publishing your update log.** That page has no password on it by design — your browser has to keep reading it across the restart, when nobody is logged in — and it was answering with the last forty lines of `update.log`. That is `docker compose` output: image names, absolute paths, the layout of your server's filesystem. Nothing in CITY_NET has ever displayed it. It now returns the phase and a short reason, and the detail stays in `backend/data/update.log` on your machine, where it was already being written.

- **The update helper no longer runs through a shell.** The command that recreates your stack was assembled as a line of shell text with your project's directory pasted into it inside double quotes. Double quotes look like protection and are not — they stop a path with spaces from splitting, but they do not stop a path containing `$(...)` from being *executed*. That path comes from Docker's own labels. The command is now passed as separate arguments with no shell involved at all, which removes the possibility rather than guarding one instance of it. As a side benefit, a project folder with a space in its name now works.

- **Two upload routes accepted any file type.** Battle map images checked nothing at all, and music checked the `Content-Type` the *uploader* wrote into the request — a claim about the file rather than a reading of it. So a file named `payload.html` could be stored under that name in a folder served without a password, where the extension decides what a browser thinks it is. Both now check the extension, which is the part that actually determines how the file comes back out.

  **The lists are drawn around what actually works, not around what is safe** — every image format the map renderer can draw, SVG included, and every audio format a browser will play, including Opus and AAC that the old check turned away for having an unusual `Content-Type` rather than for being unplayable. What makes a generous list safe is the change below, not a short list.

- **Everything under `/uploads` is now served sandboxed.** Files that came from outside are told, at the point they are served, that they may not act as part of this site — no cookies, no stored data, no reaching anything of yours — and browsers are told not to second-guess what type they are. This covers files already sitting on your disk from before, and it is what lets the upload rules stay generous instead of defensive.

### Changed

- **Update both containers, not just the backend.** The larger upload ceiling lives in the web server's config, which ships inside the frontend image. A normal `docker compose pull` takes care of it; an install that updated only the backend would find large maps refused by the proxy before the app ever saw them.

- **Running without the Docker socket is now a documented choice rather than a broken install.** That socket is root on your host, so removing it is a sensible posture for a server exposed to the internet — everything keeps working except the update button, which refuses with an explanation. The refusal now offers updating from the host as an equal option instead of only telling you to add the socket back. See UPGRADE.md.

- **UPGRADE.md now states plainly what you are trusting when you press Update.** Images are pulled from Docker Hub and run as root with the host socket, so that account's security is your install's security. That is true of any auto-updater; it should be written down rather than implied, along with the two ways to opt out.

### Fixed

- **A rejected upload now tells you which file and why.** Every refusal said a different amount and the most common one said nothing at all: a file over the size limit was never handled, so it came back as a web page the app then tried to read as data — what you actually saw for uploading a large map was a syntax error about an unexpected `<`. Refusals now name the file, say what was wrong with it, and list what would have worked, with the size limit included. The selected-file line names the file too, rather than only its size.

- **The web server in front of CITY_NET would have rejected a large map before the app saw it.** It had its own 25MB ceiling on request bodies, separate from the app's, so raising the map limit alone would have achieved nothing in a Docker install — the upload would have failed with a bare "413" from the proxy, naming neither the file nor the reason. Both now agree, and a test checks that they still do.

- **A failed update could leave the app waiting for a restart that was never coming.** The image pull already reported a bad exit, but the step after it — the helper that recreates your containers — did not, so if that failed the progress display sat on "restarting" indefinitely. It now says so. (On a successful update this never fires, because the helper replaces the very container watching it, which is the whole reason it exists.)

- **An upload interrupted halfway no longer leaves a file behind for ever.** Uploads are written to a temporary file while they arrive; every normal outcome cleans up after itself, but a server killed mid-transfer cannot. Those leftovers — up to the full size limit each — are now swept at startup. Nothing that reached the map library is touched, and an upload in progress is left alone.

- **Animated maps show a preview in SELECT EXISTING.** They are listed there now, and that gallery draws every entry as a still image — so a loop appeared as a broken icon.

- **The map uploader now offers video in the file picker.** It was images only, so an animated map could not be selected without switching the dialog to show all files — and until now, doing that got you a successful upload and a blank map, because nothing in the app could draw one.

---

## [1.9.4] - 2026-08-21

A pass over everything the server does that leaves the process.

Nothing here was being exploited. Two features reach services we do not own — the update check and the Companion character import — and they had grown two separate sets of gaps, each easy to get right once and easy to forget twice. Almost nothing here changes what you see; the one exception is an update check that used to lie to you, below.

Docker installs need do nothing. If you run your own reverse proxy in front of CITY_NET, see UPGRADE.md — there are two header lines to add.

### Security

- **Anyone could stall the whole server by asking for the version.** `GET /api/version` is open on purpose, so a client can watch for the restart an update causes — and it shelled out to `docker info` every single time it was asked. That call blocks everything else the server is doing until Docker answers, so a loop of requests to an unauthenticated endpoint was enough to hold the entire thing still. Whether a Docker socket is there cannot change while the process is running, so it is now asked once at first use and remembered, with a timeout for a socket that is present but not answering.

- **The Companion import has a ceiling now.** It is the one open route that spends *our* outbound requests on an anonymous caller's word, which made it two things it should not be: a way to point this server's address at a third party as fast as you can send requests, and a way to walk the six-character code space and read back whichever characters answer — other people's characters, not ours to hand out.

  Ten attempts per ten minutes, per caller. Importing your own character is something you do once, and a couple more times if you mistype the code, so this is generous to a person and useless to a script. Requiring a login instead would have closed the same holes and taken the feature away from the people it is for: an open game has no player accounts to check.

- **The update check had no time limit at all.** It stopped after five pages of tags, which bounds pages rather than time — so a registry that accepted the connection and then said nothing left the request hanging with no end to it. It also read the address of the next page out of the reply it had just been given, which let whoever answered choose where this server knocked next. Only the path is taken from the reply now; the destination is ours. And a response can no longer grow without limit while being read.

- **Errors from Docker Hub are no longer repeated back to the browser.** They can carry host paths and internal addresses that were never ours to publish, and an admin can only retry or wait either way.

### Changed

- **Every outbound request now goes through one place.** A named destination, HTTPS, a deadline that covers the whole exchange rather than just the connection, a size limit, and no following of redirects — none of which a caller can opt out of and none of which has to be remembered twice. It means the answer to "what does this app talk to, and under what rules" is one short file rather than a search.

- **The server can tell your table apart.** Every request arrives through the frontend's web server, which was not passing along who sent it — so as far as the backend could see, everyone at the table was one caller. Anything counting per person would have counted the whole house together, and the first player to import a character would have used up everyone's allowance.

### Fixed

- **A throttled update check told you that you were up to date.** Docker Hub rate-limits anonymous requests. When it did, its refusal was read as though it were a list of releases — an empty one — and an empty list is indistinguishable from there being nothing newer to install. So the check reported **"You're up to date"** while never having found out. It now says the registry refused the request, which is a thing you can act on: wait, and ask again.

  Whether you ever hit this depends on how often you press the button and what else shares your address, which is exactly why it was worth fixing rather than leaving to chance.

- **The update tests had been quietly talking to the real Docker Hub.** They stubbed the network at a layer the code stopped using, so the stub silently stopped applying and the suite kept passing — because the real registry happened to agree with what the tests expected. It would have started failing on its own the day a release was published. The suite now refuses any real outbound call and names the address it caught, so this cannot happen a third time.

---

## [1.9.3] - 2026-08-18

Cyberpunk RED characters can arrive from the Companion, by code.

### Added

- **Import a character with a six-digit code.** Build a character on the Cyberpunk RED Companion, export it, and type the code into `IMPORT_SHEET` — stats, skills, humanity, lifepath, and the names of your weapons, cyberware, gear and vehicles all come across. A third source beside the fillable PDF and the paste box, offered under Cyberpunk RED only, since the Companion is a Cyberpunk tool.

  The fetch happens on the server rather than in your browser, so your address never reaches a service you did not choose to contact. It fails into a sentence rather than a hang: a code that does not resolve reads differently from a service that is down, because those are two different things to do next about.
- **The preview is its own window.** What an import would do is the thing you have to read before agreeing to it, and it was previously a block below three inputs in a pane that scrolls. Now it opens beside the dialog with everything visible at once: what was recognised, what was skipped, and — new — **what the source never had**. An export names your car but carries no SDP, and being told that is the difference between "the import worked" and "the import is broken".
- **IP and Reputation on the Cyberpunk RED sheet.** Both are currencies a table spends between sessions and neither had anywhere to live but prose in the notes.

### Changed

- **Applying an import replaces the sheet rather than merging into it.** Merging quietly kept the past: a skill you dropped at the source stayed on the sheet, and a weapon row that no longer existed kept its damage.

  Because that is destructive, it goes through a confirmation that **names the fields you will lose** — not a warning, a list — so you can cancel and write them down first. Which vehicle you are riding in survives a replace: that is not character data, and re-importing a sheet should not turn you out of a car mid-session.
- **The icon rail labels show on hover.** They were browser tooltips, which only appear once the pointer has *rested* — so the label came a beat late and never at all if you kept moving. Every rail button now has one, and they behave the same as each other, which they previously did not.

---

## [1.9.2] - 2026-08-17

Enemy vehicles for the GM, and friendly NPCs who can ride along.

### Added

- **An `ENEMY VEHICLES` window, for the GM.** Every vehicle on an NPC sheet, grouped by that NPC's folder, with the hull bar, REPAIR and DAMAGE, and the MOVING toggle. Two ways in, both admin-only: the sidebar, and a button on a token menu.

  **Nothing had to be stored to make them persist.** NPC sheets already render the vehicle section and already live in folders, so an enemy van typed last session has been sitting there all along — what was missing was a read, since every roster query filtered NPCs out. Fill one in, and it is there next session.

  The roster is asked for rather than pushed, and refused to anyone but the GM, so a player's client never holds enemy hulls or armour at all. Attackers still see the cover badge on the token, which already worked.
- **Seating for enemy vehicles, from the tokens on the map you are looking at.** Any of the GM's tokens can be put in a seat — including ones with no character sheet behind them, since a nameless ganger in the back of a van is just a token. The pickers filter to the city map or the battle-map floor currently in view, because running a rooftop fight should not mean scrolling past every ganger in the city.

  Friendlies are offered alongside hostiles but marked apart, in blue: both being the same green is how a body from your own side ends up in a hostile driver's seat in a hurry.
- **Players can invite friendly NPCs into their cars.** Friendly tokens on the map level appear in the seat pickers beside the people at the table. Hostiles are not offered, and are refused by the server rather than merely hidden — a picker is a suggestion, the server is the rule.

  Anyone can turn an NPC out again, GM included. The rule that only you or the GM can empty *your* seat protects a person's autonomy; a token has none, so an invite is always undoable.

### Changed

- **A seat holds one occupant, whichever kind.** A person's seat and an NPC's are stored in different places — a player's on their own sheet, a token's in a new table — so taking a seat now turns out whoever was in it either way. Without that, a car quietly seats two bodies in one place and nobody notices until the shooting starts.
- **A passenger who walks off the current map level stays visible in their seat**, marked `OFF MAP`, rather than reading as empty — which would have let the next change to that seat turn them out unintentionally.

### Fixed

- **The vehicle roster reaches a player who has just logged in.** Someone who had not added a vehicle of their own saw an empty window even with other people's cars on the roster. A client asks for the roster before the user logs in, so that request is dropped by design and a push at login covers it — but the push was still limited to Cities Without Number and still read CWN sheets whatever system was live. Nothing else refreshed the window until somebody happened to save a sheet. Applying an imported sheet had the same fault, one layer along.

---

## [1.9.1] - 2026-08-16

Cyberpunk RED gets vehicles, sharing the machinery 1.9.0 built for Cities Without Number.

### Added

- **A vehicle section on the Cyberpunk RED sheet.** Name, SDP and its maximum, SP, seats, archetype, speed and cost as reference, and notes. Four vehicles, empty ones collapsed, `SEATING` in the header beside the collapse toggle — the same place, and the same order on the GEAR tab, as the CWN sheet.

  There is no picker for the book's vehicle table and there cannot be one: that table is not ours to distribute, where CWN's is published under a licence that permits it. **ARCHETYPE** fills the block instead, from seventeen archetypes of our own — `BIKE`, `COMPACT CAR`, `SUPERCAR`, `SPEEDBOAT`, `CABIN CRUISER`, `AERODYNE`, `AIRSHIP` and the rest — on a scale that belongs to nobody. They are approximate on purpose and every field stays editable, so a table wanting their own book's values types four numbers over the top and keeps the seats and the wireframe. The vehicle's name follows the archetype until someone names it themselves, and then it is theirs.
- **Eleven more wireframes**, for the water and civil aircraft the CWN table has none of. Keyed by what the shape is rather than by any book's name for it, so a third system can reuse a speedboat without inheriting somebody else's vocabulary. Twenty-one shapes now.
- **Ramming, the driver's weapon.** Offered in the attack panel as `RAM · 6d6` to whoever holds the driver seat, and resolved whole rather than rolled to hit — driving into a thing is not an attack. Both vehicles take the same damage and armour does not apply, so ramming a parked car to death costs you most of a hull; the result says both hulls every time, because that is the half a table forgets. Everyone aboard both vehicles is named for the crash injury, which is what the seat roster is for.

  Targeting a token decides what you hit: aim at someone in a car and the car takes it, aim at someone on foot and they do. Resolved on the server, because a client deciding that could aim at a passenger and leave the car untouched.
- **A downloadable blank form for the sheet importer.** The dialog always accepted a fillable PDF, but there was nowhere to get one — you needed a sheet whose field names happened to match. `↓ DOWNLOAD BLANK FORM` gives you that sheet, for each of the three systems that have an importer. The field names are the contract, so a test walks every label on every form back through the importer: a box the importer cannot read is one a player fills in and loses.
- **The importer understands vehicles**, for both systems. A car already written down elsewhere comes across rather than being retyped — which matters most in Cyberpunk, where there is no table to pick from. A `SDP` value also seeds the current pool, or every imported vehicle would arrive already wrecked.

### Changed

- **The seating window no longer knows a game system.** It read the wireframe and the seat names from the CWN book table directly, which meant a second system could only have a seating diagram by forking the component. Both now arrive through one resolver, and a test drives the window with no CWN behind it at all.
- **Vehicles are a registry rather than a hardcoded system.** Which systems have them is now a list, and the active system travels with each call — so a table that has played both does not find last campaign's cars on this campaign's roster. Neither system lists the other's vehicles or players, or can seat into or damage the other's cars.
- **Cities Without Number gained vehicle import fields**, which it never had. Less load-bearing there, since picking a book type fills the stat block, but a car edited away from its preset now survives a round trip.

---

## [1.9.0] - 2026-08-15

Cities Without Number gets vehicles: on the sheet, in combat, and shared across the table.

### Added

- **The book's vehicle table, as presets.** Ten vehicles from p.82 — Motorcycle to Dropcraft — with their AC, HP, Armour, Trauma Target, Speed, Crew, Hardpoints, Power, Mass, Size and cost. Picking a TYPE fills the whole stat block, and the row then follows it: a Motorcycle shows no weapon mounts because it has no hardpoints, a Tank shows three.

  Armour is left unset on the Tank, APC and GEV. The book prints `*` and `**` there rather than a number, meaning an immunity the GM rules on, and inventing a rating would be worse than writing the rule into the vehicle's notes — which the preset does.

  Every row is pinned to the book by a test holding the table verbatim, in its own column order. Five values had already been transcribed wrong from a screenshot before that existed.
- **Ten wireframes, one per vehicle.** Drawn rather than illustrated: the city is wireframe with deliberately low segment counts, and a photo-real car dropped into that reads as a foreign object. Stroke-only and `currentColor`, so each takes the theme it is rendered in.
- **Mounted weapons from the book.** Ten guns a hardpoint can carry, as a picker on each mount that fills damage, trauma and skill. Five are purpose-built vehicle weapons; the rest are Heavy weapons from the personal tables, two of which have no fixed damage at all — a grenade launcher fires whatever you loaded.
- **Vehicle fittings, against a Power and Mass budget.** All 24 from p.84 as a per-vehicle list: install, remove, and a running `POWER 2/8 · MASS 6/15` that turns red when overloaded. Mounted weapons count toward the same budget, because the book is explicit that a hardpoint costs Power and Mass just as a fitting does.

  A list rather than a dropdown filling fields, because a fitting comes off again. Several rewrite the stat block — Extra Durability is +25% HP, Hardpoint Support adds a mount — and a control that wrote those numbers in would have no way to take them back. The effects are printed; the numbers stay yours. Power Systems raise the pool rather than un-spending, so two of them read as `POWER 0/14 (+6)` rather than as minus six spent.
- **A shared VEHICLES window.** A picker across every player's sheet, the vehicle's wireframe with a leader line and a dropdown per seat, a MOVING toggle, and its AC, AR, HP and crew count — so the table can read a car without opening anyone's sheet.

  Seats come from the book's Crew number, so a Motorcycle seats one and an APC sixteen. Guns are deliberately *not* seats: a Tank is crew 3 with three hardpoints and can never man every gun and drive at once, and making each hardpoint a seat would hand it a fourth body and quietly resolve a tension the rules intend.

  Anyone can seat anyone — piling into a car is a decision the table makes out loud — but only you or the GM can take you out, enforced on the server rather than by hiding a button.

  Three ways in, all the same window:

  - **`VEHICLES`** under GEOMETRY_PROTOCOLS in the sidebar
  - **`SEATING`** in the sheet's VEHICLES section header — beside the collapse toggle rather than inside the section, so folding it away does not take the button with it
  - **`VEHICLES`** on a token menu, shown only once some vehicle exists

  Players are listed by character name rather than login, since nobody at the table thinks of each other by account name.
- **A car badge on the sheet and the token menu**, naming the vehicle you are in, with the way out. Shown on anyone's token but inert unless it is yours: seeing that someone is in a car is the reason it is there.
- **A hull bar in the VEHICLES window, with REPAIR and DAMAGE.** Combat already wrote the vehicle's HP when someone shot the car; what it never covered was the repair afterwards, or a crash, or a ram — all of which meant opening the owner's sheet and editing a number. The bar grades green to amber to red at the same thresholds as the character health windows and reads WRECKED at zero.

  Both directions clamp to the hull on the server: a repair cannot exceed the maximum and damage cannot go below zero, because *destroyed* is derived from HP rather than stored, and an unclamped write could invent a state the rules have no name for. Everyone sees the bar; only the owner and the GM get the buttons, since taking someone else's car apart is what shooting it is for.

### Changed

- **There is no CUSTOM vehicle.** It was a hole rather than a feature: with no type a vehicle had no crew, no hardpoints and no Trauma Target, so it seated one person, refused to fire the mounts you could still fill in, and took traumatic hits twice as often as any real one — none of which said anything on screen. Every vehicle is one of the book's now; start from the nearest and edit the numbers.

  The section holds nothing until you add something, and a new vehicle starts as a Motorcycle. Changing the type renames it, unless you have given it a name of your own — a vehicle called MOTORCYCLE has not been named, one called Betty has.
- **Attacks on someone in a vehicle hit the vehicle.** Armour Rating subtracts and the remainder comes off the vehicle's HP; the people inside are untouched until it is destroyed, at which point it stops being cover. A vehicle's AC is its own plus the driver's Drive while moving and four *worse* while stationary, and firing out of a moving one costs four either way.

  Damage lands on the owner's sheet, so four people in one car share one pool. Every unreadable state resolves to *on foot* — an owner who logged out, a row never filled in, a wreck — because a broken reference should cost someone their cover, never make them impossible to hit.
- **Mounts can be fired at all**, from the weapon picker, keyed by the *(vehicle, mount)* pair so mount 1 on two different cars do not shadow each other. A gunner can fire the guns of a car they are riding in: the to-hit was already built from the attacker's sheet, so they fire someone else's cannon with their own skill.
- **Only weapons the book marks `!` can traumatise a vehicle.** Every trauma die was working on cars. A pistol's trauma die is devastating to a person and does nothing at all to a car. The marker rides on the trauma value — `d20/x4!` — because the damage string is fed to the dice roller and a marker in it would break the roll.
- **A vehicle rolls trauma against its own Trauma Target**, not against that of whoever happens to be sitting in it.
- **A CWN attack reads the defender's sheet before rolling to hit**, not after. Whether they are in a vehicle decides the AC. It was already being fetched twice further down, so this is one read where there were two.
- **Repeated sheet entries collapse.** Six vehicles declared meant thirty rows of blank fields on a sheet with no vehicles on it. Only entries holding data render, plus one on an empty sheet, and `+ ADD` reveals another. Each has a REMOVE behind a confirm click.
- **Themes carry a vehicle accent.** Seat markers use each theme's own secondary colour rather than one imported hue, and only to mark a seat as occupied — the leader lines, the labels and an empty seat are drawn in the theme's own colour, because they are part of the diagram. Monochrome stays monochrome.
- **New column on `locations`: `vehicle_state`.** Added by the usual startup migration — no action needed on upgrade, and empty for anyone not in a car.

---

## [1.8.2] - 2026-08-14

### Added

- **A roll button for BODY in Cyberpunk RED.** It was the one stat with a modifier and no way to roll it. The roll is resolved server-side by field id like every other, which is the part adding a button alone would have missed — and a test now walks the template and fails if any roll button lacks a server-side roll behind it, so the next stat added cannot render a control that does nothing when pressed.

### Changed

- **The Cyberpunk RED stats grid groups the rollable stats first.** BODY moved up among the stats you roll, and MOVE and LUCK moved to the end, since neither is a check: MOVE is a movement allowance and LUCK is a pool you spend. The grid no longer mixes the two kinds together.

---

## [1.8.1] - 2026-08-02

### Added

- **An optional development channel, selected by one setting.** `IMAGE_TAG=latest` by default, which is stable; `IMAGE_TAG=dev` follows development builds. That is the same variable `docker-compose.yml` interpolates to decide which images are pulled, so what the update check offers and what it installs cannot disagree — the check reads the deployment's own tag rather than a separate declaration of intent.

  Development builds are tagged `X.Y.Z-dev`, with a counter accepted but not required, so `1.9.0-dev` and `1.9.0-dev.7` both work and introducing counters later is a build-workflow change rather than a code one. A dev build of a newer release is offered to someone on an older release, the release itself supersedes its own dev builds when it lands, and a release user is never dragged back onto a dev build of the same version. A pinned version tag counts as stable, since pinning is not a channel.

  A `Dev Build to Docker Hub` workflow publishes them, on manual dispatch or a push to a `dev` branch. It runs the test suites first, never touches `latest`, and pushes two tags per build: `dev`, which is what `IMAGE_TAG=dev` pulls, and `X.Y.Z-dev.N`, which is the only form the update check can see — `dev` is not a version and is filtered out of the tag listing. It refuses to run when `package.json` still holds an already-released version, since `X.Y.Z-dev` sorts *below* `X.Y.Z` and such a build could never be offered to anyone.

  `IMAGE_TAG` must also reach the `.env` beside `docker-compose.yml`, which the setup steps already cover by copying `backend/.env` to the project root: compose interpolates from the project file rather than from `env_file`.

### Fixed

- **Dev builds could hide stable releases from everyone else.** The update check read a single page of a hundred registry tags. Tags come back ordered by recency, so a run of development builds after a release fills that page with `X.Y.Z-dev.N` — every one of which a stable deployment filters out, leaving it with nothing and reporting no update available when one existed. It reads further pages now, but only while it has found nothing usable: the newest release is on the first page in the ordinary case, so this normally makes exactly one request as before. Bounded at five pages, so a registry that keeps offering another one cannot hang the check.

  It fails quietly and selectively, which is what makes it worth fixing ahead of the arithmetic — only people on older versions, only on the stable channel, with no error anywhere.
- **One dev tag on the registry would have silenced update notices for everyone.** The tag filter was `/^\d+\.\d+\.\d+/`, unanchored, so `1.9.0-dev` passed it and then parsed to `NaN` — which made the sort comparator return `NaN`, leaving the ordering undefined and letting a prerelease surface as the newest tag, whereupon the version check correctly refused it and reported no update at all. Version tags are matched strictly now, and sorted by a comparator that understands them.
- **The in-app updater could sit on `WAITING FOR SERVER` indefinitely.** Every step failed silently — both child processes discarded their output, the route answered "Update started" before checking anything could work, and a non-zero exit from `docker compose pull` simply returned — so a stack that *could not* update was indistinguishable from one still working, and the client polled every three seconds forever with no deadline.

  The likeliest cause on a long-running instance is the compose file's own self-mount at `/tmp/docker-compose.yml`, which the update reads. A container started before that line existed does not have it, the pull fails, and everything above turns that into an endless wait — so the instances least able to update in place are exactly the ones that have been running longest.

  `POST /api/update` now checks the mount, the Docker socket and the compose project labels *before* answering, and returns `409` naming what is missing and what to do about it. Both steps append to `backend/data/update.log`, which lives on the data volume and so survives the container being replaced. `GET /api/update/status` reports phase and error, and the modal shows them, reassures at 45 seconds that a pull legitimately takes minutes, and gives up after six with the host command to fall back to.
- **A container too old to update itself now says so immediately.** Such a container answers `POST /api/update` with "Update started" and then does nothing, so the client used to wait out the full deadline to learn what could be known at once. It is asked for `GET /api/update/status` first — a route that only exists in the self-checking build — and if that is missing the modal says the container predates it and shows the command to run on the host. The response shape is checked rather than just the status code, since a setup serving `index.html` for unknown paths answers `200` with a page. Nothing is POSTed to a server that cannot act on it.
- **The nav-panel update button had none of the above.** There were two implementations of the update flow — the modal and the panel — and only the modal's was hardened. The panel ignored the server's refusal entirely, waited on the version rather than the restart, and polled every three seconds with no deadline, so the original symptom survived in the path the upgrade guide tells people to use. Both now drive one shared client, which is the only reason a second copy could go unfixed.
- **The "read more" link on the update panel pointed at a heading that does not exist.** `README.md#updating` has no such anchor, so someone whose update just failed landed at the top of a 570-line README. Both links now go to `UPGRADE.md`, which is the actual guide.
- **A successful update could hang too.** The client waited for the reported version to change, but a build without `APP_VERSION` reports `dev` before and after. `/api/version` now carries a boot id and the client waits for the restart itself.
- **The update check offered downgrades.** `hasUpdate` was `latest !== current`, so a published tag trailing the running one counted as an update — a 1.8.0 instance was offered 1.7.4. It is a numeric version comparison now, and anything unparseable (`dev`, `latest`) is never offered.

### Technical

- The update logic moved out of the admin route into `backend/updater.js`. None of it was reachable from a test where it was, which is a large part of why three separate faults sat in it unnoticed.

---

## [1.8.0] - 2026-08-01

### Added

- **Drawn generation bounds** — the city generator gains a `DRAG_RECT` / `DRAW_AREA` toggle. `DRAW_AREA` traces a boundary the way water is drawn, and generation is confined to that shape: blocks centred outside it are dropped, road seams are clipped to it, and a footprint straddling its edge is rejected. A concave shape generates nothing in its notch, so an L or a crescent works as drawn. The traced outline stays on screen until GENERATE, unlike water, which saves immediately.
- **Street layouts** — a `LAYOUT` selector offering six distinct city types. Everything downstream of the block list is layout-agnostic, so a layout only has to produce blocks and the roads between them.
  - **`GRID`** — two perpendicular families of streets with avenues every fourth line. Reads as Manhattan or Chicago, and is genuinely distinct from the default, which always produces *irregular* rectangles however it is tuned. That road hierarchy is most of what makes a grid look designed rather than generated.
  - **`SUPERBLOCK`** — the same recursive split with a much larger floor: fewer roads, larger plots, open ground between them. Soviet microdistrict or corporate arcology.
  - **`RING`** — a beltway city, San Antonio being the reference: concentric loop roads with elevated arterials running out from downtown. The corners of a square selection are left empty on purpose, because a ring city is round.
  - **`ORGANIC_CELLS`** — a Voronoi diagram with streets along the cell boundaries. The only layout with no right angles in it: streets meet at odd angles and blocks are wedges and pentagons, which reads as a town that grew around footpaths rather than one a surveyor set out. Long cell boundaries become avenues, so the network gets a hierarchy without one being invented — the long runs across the diagram are the ones that would carry traffic anyway.
  - **`DOWNTOWN`** — an elongated street grid whose blocks are cut into lots around their rim, facing the street, with the middle of the block left as back lots. Every other layout hands the generator one block per city block, so a block gets one structure — right for a tower in a park, wrong for a downtown, where what makes a dense city look dense is many narrow buildings shouldering together along the street. Roughly four times the buildings of `GRID` over the same ground. Block sizes vary rather than repeating one cell — short blocks, long ones, and the occasional enormous one where a street was never cut through, Washington Square being the obvious example — and the depth of the built-up rim varies with them, since a constant depth reads as a machine even when the frontages differ. A large block is ringed inward more than once so it reads as built out rather than hollow, stopping while there is still a back lot behind the buildings; a block too thin to have a rim and a middle becomes a terrace rather than one monolith the length of the block. `SUPERBLOCK` is deliberately left alone as the opposite idea rather than being turned into this.
  - **`BSP`** stays the default and an unrecognised layout falls back to it, so existing generation is untouched and a stale saved option cannot produce an empty city.
- **Generated water** — a `WATER` selector offering a `RIVER` across the region, a `COAST` cutting one edge off, or a `LAKE` inside it. Rivers and coastlines are most of why real cities look like themselves: they force asymmetry, cut districts apart, and give bridges a reason to exist, which until now only happened if a GM had drawn water first. `NONE` is the default and doubles as the off switch, so generation produces water only when asked and a GM who wants to draw their own is never overruled.
- **Park ponds** — a `PARK_PONDS` toggle gives some parks water as well as trees, with the trees standing back from the edge. Separate from `WATER` because they are different scales of decision — a river reshapes the whole city, a pond is scenery in one plot — and either is wanted without the other. Off by default.
- **Roundabouts** — a `ROUNDABOUTS` selector (`OFF` / `SPARSE` / `NORMAL`) putting a circus where major roads meet. It is an overlay on the finished road network rather than another layout, so one implementation serves all five: approaches are cut back to the ring, the ring is laid, and the island gets a monument where there is room for one or a stand of trees otherwise. An empty disc reads as a hole in the network rather than a junction, so every island gets something.
- **Seeded generation** — an optional `SEED` field. The same seed over the same area with the same options rebuilds the same city, so a map can be recreated or shared as a short string. Leaving it blank rolls a fresh seed, and the seed actually used is reported back beneath the field rather than written into it.
- **`REGENERATE`** — clears the previous generation in the selected area and builds afresh, for iterating on a district without hand-deleting it first. It keeps anything the GM authored: named structures, tokens, battle-map content and hand-drawn water all survive. Plain `GENERATE` still adds to what is there.
- **`UNDO` on the generator panel** — the same server-side undo as the admin header, reachable without leaving the panel.
- The panel now stays open after generating, instead of dropping back to the main admin list — generation is something you do repeatedly while tuning.

### Changed

- **Road hierarchy, skyline taper and per-zone setbacks.** Road width is graded by split depth, so arterials read as arterials and side streets as side streets. Building height now blends continuously with distance from the centre instead of stepping in bands, which turned the skyline from flat plateaus with hard seams into a taper. Corporate plots leave forecourts and slums and markets build to the lot line, via a per-zone lot coverage applied after the aspect clamp.

### Fixed

- **Water bridges no longer pierce the buildings they pass over.** Placement deliberately ignores overpasses so the ground beneath a deck stays buildable — that is what stops an elevated road sterilising every block it crosses — but nothing then stopped a tower rising straight through one. Anything under a deck is now capped just below it, and where the deck is too low to build under at all, near its ramps, the building is dropped rather than squashed to nothing.

### Technical

- **A drawn boundary is a water polygon with the sign flipped** — water keeps what falls outside, a boundary keeps what falls inside. `clipSegmentToLand` was generalised into `clipSegmentToPolygons(seg, polys, keepInside)` so the two share one implementation and cannot drift; there is a test asserting they are exact inverses. `footprintOutsidePolygon` mirrors `footprintInWater` but is stricter: water asks whether a footprint touches water at all, a boundary asks whether all of it is inside.
- A boundary of fewer than three points cannot enclose an area and is treated as absent, falling back to the plain bounds rather than generating nothing and looking like a broken button.
- Skipping a block draws no randomness, so generation without a boundary splits byte-identically to before. Tests pin that at both the split and the whole-city level.
- **`RING` fills the disc with a single sub-layout and lays its arterials over the top.** A first version partitioned the disc into annular sectors and sub-laid each one, which produced a sparse, fragmented city — a sector's bounding box is far larger than the sector, so most of what each run generated fell outside its own region and was discarded. Density is now on par with the default over the same area.
- **`RING` elevates its spokes but leaves its loops on the ground.** A closed loop has no ends to ramp down at, so an elevated ring either never meets the street network or does so at one arbitrary point. Spoke ramps are sized as a fraction of the spoke rather than a fixed length, so both ends reach the ground however large the city is — a fixed ramp longer than half the deck leaves it ending in mid-air.
- Spokes run from the innermost loop outward rather than converging on a point, which removes a starburst of dead ground at the centre and is closer to how highways meet a downtown loop.
- `LayoutFn` may return overpasses alongside blocks and roads, and `generateCity` merges them with whatever bridges the water needed. `splitCity` gained an optional minimum block size rather than `SUPERBLOCK` being a parallel implementation.
- **`Block.lot` lets a layout subdivide a block itself.** The generator trims road padding off a block, clamps its aspect toward square and applies a per-zone setback — three rules that exist to turn a whole city block into one sensible plot. Applied to lots inside a subdivided block they pad the neighbours apart, square up the narrow frontages and pull the row back off the street, which is every ingredient of a street wall undone. A block flagged `lot` skips all three, its footprint being already decided. No existing layout sets it, so all five are untouched, and there is a test asserting that.
- **Three app-wide conventions a generator must not override.** None is what its name suggests, each is asserted in a test, and getting any of them wrong produces a structure that does not look like it belongs to the same city. `color: '#00ff00'` is not green, it is the sentinel meaning "inherit the theme" — the renderer resolves anything else verbatim, so naming a real colour opts a structure out of theming entirely. `polyCount: 5` is not a quality setting: everything is drawn as a wireframe, so the segment count *is* the look, and a 16-segment cylinder reads as a bright striped cage beside a city of pentagonal prisms. And `shape: 'rhombus'` is not an octahedron, it is a player or NPC token — `TOKEN_SHAPES` treats it as one on the server, a purge spares it as player content, and `OverlapChecker` publishes it in `activeRhombuses`, so a structure using one as a finial publishes a fake token inside itself.
- **A roundabout island is a tiny lake, as far as roads are concerned.** `clipSegmentToLand` already cuts a segment out of a polygon and leaves the approaches stopping at its edge, which is exactly what a junction does to the roads meeting it — so trimming reuses the water clipper rather than a second implementation, and the ring reuses the arc sampling `RING` uses for its beltways. Siting has to handle two kinds of junction: a BSP or Voronoi network joins at shared endpoints, but `GRID` lays each street as one full-length span, so its crossings share no endpoint and are found only by intersecting segments — `segmentCrossing` was promoted out of the water clipper for that. The whole pass runs *after* `consolidateRoads`, which snaps nearby endpoints together and would otherwise snap a ring of short segments into a blob.
- **A Voronoi cell is reduced to the largest rectangle that fits it.** `Block` is `{x, z, w, d}`, and the plot filler lays buildings out along a rectangle's axes — a pentagon has no axes to work with. Fitting a rectangle inside each cell keeps that 1180-line generator completely untouched while still delivering the irregular *street pattern*, which is where nearly all of the look comes from. The rectangle rarely fills its cell, so setbacks vary from plot to plot for free. Cells are built by half-plane clipping rather than a sweepline: for the hundred or so seeds a city needs it is fast enough, and Fortune's algorithm would be several hundred lines of beach line and event queue to save milliseconds nobody is waiting on. Seeds sit on a jittered lattice — a perfect lattice gives a honeycomb as machine-made as the grid, and fully random seeds clump into slivers too thin to build on.
- **Water is generated before the split; ponds after it.** The split is already water-aware, so generating a river first means the road grid stops at the banks of its own accord and bridges are sited from the stubs left there — generating it afterwards would mean cutting finished roads, which is a different and worse problem. A park pond is the opposite case: the park only exists once the split has produced the block it sits in. That is safe because a pond is contained by its plot and never reaches a road, and ponds are kept out of the water array the split, the shoreline roads and the bridge siting were built from. A test pins it: a ponded and an unponded run of one seed give identical roads and overpasses.
- **`water_bodies` gains a `generated` column**, so a regenerate can clear its own river without destroying a lake the GM drew. Existing rows default to `0`, so everything already on a map counts as hand-drawn. The migration runs on startup — a server on older code will accept generated water but store it as hand-drawn.
- **Seeding reached the buildings, not just the layout.** `cityGen/` had a single `Math.random` (the injected default), but `generateThemedBuildingsForPlot` had forty of its own, so a seed reproduced the street layout while the buildings on it changed every run. The rng is threaded through to the plot filler. It is deliberately not crypto-backed: 1.7.1 moved outcome-deciding rolls to OS entropy, and city layout is cosmetic.
- **`POST /purge-region`** clears a region's generated content in one transaction and emits a single update, rather than the panel issuing a delete per object. It distinguishes generated content from authored content by `isUserDefinedName`, token classification, battle-map membership and the new water flag.
- Region membership and counting moved out of `AdminPanel` into `cityGen/region.ts`, and seeding into `cityGen/rng.ts`, so both are testable without rendering the panel.

---

## [1.7.4] - 2026-07-28

### Added

- **Map export** — a new **EXPORT** tab in the admin panel writes the city out as a top-down PNG or a WebM video. Both frame the whole map from actual content bounds, so everything lands in one shot however far the city sprawls, and both carry a translucent `CITY_NET` watermark with the repo URL beneath it.
  - **Resolution** — `1080P` / `2K` / `4K` / `8K`. The names describe width; height follows the city's aspect ratio, and the pixel count is shown beside each label so the mapping is unambiguous. Video is capped at 2K.
  - **Record length** — 5 / 10 / 30 seconds, with a `● REC` indicator and seconds-remaining readout while capturing.
  - **`INCLUDE_GRID`** (on) puts the ground grid in the shot, where it reads as map paper. **`INCLUDE_HIDDEN`** and **`INCLUDE_TOKENS`** (both off) keep GM-only structures and player tokens out, so a shared export cannot leak secrets and is a clean map rather than a snapshot of where everyone stood. Tokens never affect framing in either state, being mobile.
  - **`TRANSPARENT_BG`** renders the PNG without the theme background, for compositing over paper texture in an image editor. PNG only — WebM has no dependable alpha channel.
  - Files are named after the live map: `nightcity-2026-07-28.png` rather than `city-map-1753718400000.png`.
- **Export framing from real city bounds** — bounds account for building rotation (via circumradius, correct for all three rotation axes), road width rather than just centrelines, water bodies, and overpasses. The camera centres on the city centroid, so a city generated off-origin is no longer cropped.
- **Sign rotation on all three axes** — signs gain `rotation_x` and `rotation_z` alongside the existing yaw, with sliders and `LAY_FLAT` / `STAND_UP` presets. `LAY_FLAT` pitches a sign face-up with its text running north, so signs work as ground labels read from a top-down view.
- **`UNDO` in the DRAW_WATER panel** — the same server-side undo as the admin header, so a mistraced body can be reverted without leaving the panel.
- **The live map is remembered** — `active_map_name` is recorded in `global_settings` when a map is saved or loaded and cleared when the world is wiped. Nothing tracked this before: loading a map replaced the world and forgot where it came from.

### Fixed

- **Signs no longer lose their rotation on save** — a sign pitched flat sprang back upright on reload. Nothing in the stack handled pitch: the save path read only `rotation.y`, the schema stored only `rotation_y`, and the renderer hardcoded the other two axes to zero. All three now persist end to end. Existing signs are unaffected — the migration defaults to 0 and the renderer coalesces nulls.

### Technical

- **Recording renders off-screen rather than mirroring the live canvas.** Mirroring pinned the video to the window size and meant the resolution choice could not reach it. Rendering through its own camera also means recording never touches the live view — no camera fly-to, no locked controls — and it can reuse the PNG's orthographic camera, so the video is square-on rather than a perspective view leaning at the edges. `makeExportCamera` is shared by both paths so they cannot drift apart.
- **One off-screen `WebGLRenderer` is reused for the session.** Building one per export exhausted the browser's WebGL context budget, at which point it evicted the live city canvas and the scene went black. `forceContextLoss()` was the cause of the loss it was meant to prevent.
- **PNG size is clamped to what the GPU can render**, read from `MAX_RENDERBUFFER_SIZE` and `MAX_TEXTURE_SIZE`. The clamp considers both axes: a tall narrow city at 4096 wide implies a height several times that, and breaching the limit fails the render outright or returns a blank image. Aspect ratio is preserved when scaling down, and the reduction is logged rather than silent.
- **The recording countdown derives from a wall-clock deadline** rather than decrementing per tick. Rendering the scene twice per frame starves timers, and a decrementing counter loses every dropped tick permanently — the display fell behind and then snapped from a few seconds straight to zero when auto-stop fired.
- **Frames are throttled to 30fps.** `requestAnimationFrame` fires at the display rate, and anything above what the recorder samples is GPU work thrown away.
- Recorder codec falls back vp9 → vp8 → webm → browser default, with `onerror` handling so a failed capture cannot wedge the button on `STOP_RECORDING`.
- The grid's fade radius is widened for the duration of an export. `fadeDistance` is tuned for the interactive camera, and both paths frame the city from far above it, so the grid faded to nothing exactly when `INCLUDE_GRID` asked for it.
- Hidden structures are baked into shared `InstancedMesh` draw calls and cannot be switched off by scene traversal, so the export suppresses them through `renderLists` and waits for the commit before capturing.
- **`preserveDrawingBuffer` removed from the main `<Canvas>`.** It was required while recording read the live canvas; now that recording renders its own frames, it was a permanent cost to every player for nothing. `overheadFlyHeight` and the canvas-mirroring composite loop went with it.

---

## [1.7.3] - 2026-07-27

### Added

- **Custom dice** — the GM can define dice with any number of sides and any face values, and every connected player can roll them.
  - **CUSTOM_DIE.EXE** — draggable build window opened from the dice roller. Name is required and must not collide with a standard die or an existing custom die; the side count is typed and confirmed with SET, which generates one input per face (20 visible before the list scrolls).
  - Faces accept anything — numbers, words, symbols. A roll is summed only when every face is numeric; otherwise the result lists the faces with no total. Signed values like `+1` count as numeric, so ladder-style dice still total correctly.
  - Dice are stored server-side and shared with the table. `GET /api/custom_dice` is public so players see the GM's dice; create, edit and delete are admin-only. Each change broadcasts `customDiceUpdated` with the full list, so players already online pick up a new die without reloading.
  - Only admins see the create button, the edit cog and the delete control.
- **System dice** — `GET /api/system_dice/:system` serves read-only dice that ship with a game system, merged into the roller ahead of the GM's own. They are defined in code rather than seeded into the database, so an app update changes the definitions with no migration and there is no row for an admin to edit or delete — the route exposes no write verbs at all. Seeded with the Fate ladder die (`dF`), dormant until a Fate system is added.

### Changed

- **Roll definitions are resolved server-side.** `requestCustomDiceRoll` now takes only a die id and reads the definition from the database (or the built-in manifest); it previously accepted a die object from the client, which meant face values could be forged.

### Fixed

- **Custom dice rendered nothing in the tray.** `DiceScene` infers the die shape from the results key parsed as a number, but custom rolls key by die name — `parseInt('Fate')` is `NaN`, which built a sphere with `NaN` segments and drew no dice. Rolls now carry a `diceSides` map and a `sidesForKey` helper resolves the shape, so a 4-sided die renders a tetrahedron. The helper falls back to a d6 rather than `NaN` for any unrecognised key, and sphere segments are capped so a 999-sided die cannot stall the tab.
- **Editing a die with the window already open left the form blank.** The builder seeds its fields from `useState` initializers, which only run on mount, so clicking the cog changed the prop without reloading the form. App now keys the component on the die being edited; the window position moved up to App so it no longer jumps back to centre on the remount.

### Tests

- 585 backend / 844 frontend — new suites: `custom_dice` (API validation, auth, duplicate-name conflicts), `system_dice` (manifest integrity, absence of write routes), `sockets.customdice` (built-in vs database resolution, summing rules, count clamping, forged-payload rejection), `CustomDieBuilder` (create/edit modes, name-clash rules, reload-on-target-switch), `useCustomDice` (merge order, locked flag, broadcast handling, mutation errors), plus `sidesForKey` coverage in the dice tray suite.
- Fixed a latent hook bug in `useApi.test.ts`: `beforeEach(() => mockFetch.mockReset())` implicitly returns the mock, which Vitest then calls as a teardown function — invoking `fetch()` with no arguments.

---

## [1.7.2] - 2026-07-27

### Added

- **Basement floors in battle maps** — floor designation now supports `B#` (Basement N) in addition to Penthouse, Level, and Lobby. The elevator button order is PH → L# (descending) → LBY → B# (descending), matching physical building layout top-to-bottom.
- **Hide / reveal structures** — admin selection panel gains a HIDE_STRUCTURE / REVEAL_STRUCTURE toggle. Hidden structures are invisible to players; admins see them as a gray wireframe overlay with a `[HIDDEN]` label. State is persisted in the database and synced to all clients in real time.

### Changed

- **Parks generated by city gen no longer show signage** — holotree trunks are now created with `has_signage: 0`, and the location POST handler correctly stores the field so the setting survives a server restart.
- **Signage checkbox removed from the per-structure edit modal** — the sidewalk option is no longer relevant per building and has been removed from the UI.

### Fixed

- **Grid snap jump on enable** — enabling GRID_SNAP no longer teleports the selected object. The object's position is rounded to the nearest integer when snap is turned on, so the first dragged frame starts from an already-aligned position.
- **Road traffic flicker** — `GhostTraffic` cars were teleporting on every render because the `weights` array reference changed each tick, causing the `packets` memo to regenerate all car positions and speeds simultaneously. Route data is now held in a ref so `packets` only regenerates when the route count or car count actually changes.
- **Building flicker on hide/reveal** — toggling hidden state no longer causes a visual pop. Both `selectedLocation` and the `locations` array are updated atomically in a single render, so the building never momentarily switches between the instanced and interactive render paths.
- **Auto-signage z-fighting** — signs on building faces are pushed 0.04 units outward from the wall surface, eliminating the blink caused by coplanar geometry.
- **Signs one-sided** — signs were invisible when viewed from behind. Each sign is now rendered as two `FrontSide` planes back-to-back (via a `TwoFacedSign` helper with a render-prop material), so text reads correctly from both directions without mirroring.

---

## [1.7.1] - 2026-07-26

### Added

- **Water-aware city generation** — the generator predated water bodies entirely and built straight through lakes.
  - The BSP split clips each road seam to land as it lays it, so the grid stops at the shore rather than being drawn across the water and trimmed back.
  - Buildings, parks and landmarks all avoid water through a single check in the placement test. Plots centred in water are skipped; plots that merely touch a shoreline still build on their dry side.
  - **Shoreline roads** — each water body gets a road just inland of its edge, so approaches meet a waterfront junction instead of dead-ending at the water.
- **Generated bridges** — roads that meet water can be carried across by an overpass, the first time generation has produced one.
  - Crossings are sited deliberately: a road end at the shore is probed across the water and kept only when it reaches a far bank in range, comes down on dry ground, and lands on a road facing back — so every bridge joins two pieces of the network.
  - Ramps run the full length of their approach road (capped at 120), touching down at that road's junction rather than part way along a block. The two approaches differ, so runs are set per end.
  - Deck levels are 6/9/12/15, assigned by graph colouring over which decks cross. A bridge takes the lowest level none of its crossing neighbours hold, and levels beyond what its approaches can reach at a fixed 1:3 grade are excluded — height is bought with ramp length, never steepness.
  - **House rule: OVERPASS_DENSITY** — new control in CITY_GENERATOR (off / sparse / normal / heavy) scaling both how many crossings are bridged and how far a span will reach (120 / 200 / 300 units).
- **Crypto-backed dice** — every roll that decides an outcome now draws from OS entropy instead of `Math.random`. Backend rolls (roll engine, CP:R/CWN/SR6 attacks, dice tray, initiative) use `crypto.randomInt`; frontend initiative systems use `crypto.getRandomValues`. Visual and cosmetic randomness is unchanged.

### Changed

- **City generation extracted to `frontend/src/cityGen/`** — roughly 420 lines moved out of a JSX click handler in AdminPanel into a pure module that takes bounds, options and world state and returns blocks, roads, buildings and overpasses. Persistence and UI state stay in the component. The random source is an injected parameter, which is what makes the module testable; behaviour is unchanged on a dry map.

### Fixed

- **Buildings could sit inside existing structures** — the collision grid filed each obstacle under the single cell holding its centre while lookups scan a 3×3 neighbourhood, so anything wider than one 20-unit cell was only detected near its middle. Obstacles are now registered across every cell their footprint covers, with an always-checked list for degenerate sizes.
- **Buildings could sit on roads** — two causes. The road test compared a road's nearest point to a building's *centre*, which reads as clear whenever a road clips a corner; it is now an exact segment-versus-box clip. And the themed generators emit most of a structure relative to a cleared root without testing each piece, so wings and annexes escaped the check entirely — finished plots are now re-checked and rolled back whole if any piece landed badly.
- **Roads crossed under the waterfront road without joining it** — approaches overshot it and stopped just past it with no shared point, so consolidation could not link them. Road ends near the waterfront are now pulled onto it.
- **Pillars speared overpasses passing beneath them** — pillar placement checked roads only. It now also skips a column that would pass through a lower deck, while leaving pillars that merely stand under a higher one. Applies to hand-drawn overpasses too.

---

## [1.7.0] - 2026-07-23

### Added

- **Initiative tracker** — full real-time initiative system across all supported TTRPG systems. Start/end initiative per scene, roll and re-roll, drag-to-reorder, admin remove, late-join flow, and multi-scene combats that share a single turn counter.
  - **Generic** — 1d20 roll; TURN counter; order held for entire combat.
  - **Shadowrun 6e** — REA + INT + Nd6 roll (Wired Reflexes extra dice selector); PASS counter; end-of-pass −10 score decay; survivors carry decayed scores into the next pass; new-round banner when all scores drop to zero.
  - **Cyberpunk RED** — REF + 1d10 roll; ROUND counter; order held for entire combat (RAW). Exploding d10 available as an opt-in house rule (rolling 10 adds 10 and triggers another roll, chaining while 10s keep coming).
  - **Cities Without Number** — side-based initiative (RAW default) and individual initiative (opt-in house rule). 1d8 + DEX mod per combatant; ROUND counter; PCs win ties. PLAYERS side score auto-derived from the best individual PC roll; NPC side auto-created on the first enemy roll with its own 1d8; friendly NPCs slot into the PLAYERS side. Sub-ordering within sides is drag-to-reorder. Individual initiative available as an opt-in house rule in AdminPanel.
- **Initiative sidebar panel** — admin sees the tracker inline in the sidebar; players see it as a floating window or sidebar panel depending on layout.
- **Initiative nav button blink** — the initiative button pulses green (matching the unread-chat animation) when the admin starts initiative or a new SR6 round begins, prompting players to roll.
- **Sheetless NPC manual roll** — admin can type a score directly into the token context menu and add a sheetless NPC to the initiative order without a linked sheet.
- **Floor-aware NPC display** — in building battle maps, the tracker only shows NPCs on the current floor; players and city-map combatants are always shown.
- **Roll breakdown in dice tray** — initiative rolls appear in DICE_TRAY.EXE history with full breakdown: `REA(5) + INT(2) + 1d6(4) = 11` for SR6, `REF(6) + 1d10(8) = 14` for CP:R.
- **EXPLOD animation** — when the CP:R exploding-die house rule is active and a 10 fires, the combatant row flashes white→green and displays an EXPLOD badge; the dice tray history appends 💥EXPLOD.
- **SR6 NPC sheet stats** — bulk NPC rolls read REA/INT from the linked character sheet (`sheet_data` joined on location GET) rather than falling back to 3+3.
- **Player sheet stats** — player JOIN rolls fetch the player's own sheet via `GET /api/sheets/own` so REA/INT/REF are used instead of defaults.
- **House rule: Exploding Initiative Die (CP:R)** — added to the CP:R section of the House Rules panel in AdminPanel.

### Changed

- **Initiative system registry** — `InitiativeSystem` interface and `getInitiativeSystem(key)` registry extracted to `frontend/src/modules/initiative/systems/`; each system is an isolated module (`generic.ts`, `sr6.ts`, `cpr.ts`).
- **`RollOptions` interface** — shared options bag (`extraDice`, `explodingInitiative`) replaces positional args; each system reads only its own fields.
- **`diceResults` keys** — changed from `Record<number, number[]>` to `Record<string, number[]>` to match JSON serialization (object keys are always strings after a round-trip through SQLite).
- **Initiative system registry** now includes `cwn.ts`; `InitiativeSystem` interface gains `defaultMode?: 'individual' | 'side'`.

### Fixed

- **Combatant row drag** — browser was intercepting the avatar portrait as a native image drag instead of triggering the row's drag handler. Fixed by adding `draggable={false}` to portrait `<img>` elements and setting a transparent ghost image on drag start.
- **Side-view drag-and-drop** — `dragSideId` was stored as React state, causing it to be stale (`null`) when the first `dragOver` event fired immediately after `dragStart`. Converted to a ref so handlers are always synchronously current; visual indicator state (`dragOverSideId`) kept separate. Also tightened `onDragLeave` to only reset on genuine container exit (via `relatedTarget` check) rather than on every child-element transition.

---

## [1.6.4] - 2026-07-20

### Changed

- **Admin panel tabs** — reorganized the admin panel into three tabs: `CITY` (map and structure tools), `GAME` (TTRPG system, currency, pay players, bank sounds, purge chat/rolls), and `PLAYERS` (online/offline player lists with grant/revoke admin, edit requests, active editor).

---

## [1.6.3] - 2026-07-20

### Fixed

- **Docker data persistence** — all map and character data was lost on container
  restart or image update because `DB_PATH` was only set in `docker-compose.yml`.
  Running the container without compose fell back to the ephemeral `/app/city.db`
  inside the container. `ENV DB_PATH=/app/data/city.db` is now baked into
  `Dockerfile.backend` so the correct mounted path is always used.
- **Dirty image builds** — `backend/data/` was missing from `.dockerignore`,
  meaning a locally-built image could accidentally bundle the developer's database
  into the published artifact. Both `backend/data/` and `backend/uploads/` are
  now explicitly excluded.
- **DB path startup log** — the resolved database path is now printed on boot
  (`[db] opening database at: …`) for easier deployment debugging.
- **In-app update wipes data** — the self-update route mounted the host project
  directory at `/project` inside the helper container, so compose resolved
  `./backend/data` to `/project/backend/data` and passed that to the host Docker
  daemon. The daemon found no such path and created a new empty bind mount,
  wiping all map data on every in-app update. Fixed by mounting at the host's
  own absolute path so the daemon receives paths it can actually resolve.

### Added

- **Docker config regression tests** — `backend/__tests__/docker_config.test.js`
  asserts that `Dockerfile.backend` contains the required `ENV DB_PATH` and
  `mkdir` directives and that `.dockerignore` excludes the data and uploads
  directories; failures block CI before any image is built.
- **CI Docker validation job** — `validate-docker-config` job in `ci.yml` runs
  shell-level grep checks against `Dockerfile.backend` and `.dockerignore` on
  every PR and push to main, catching regressions before the release workflow runs.

---

## [1.6.2] - 2026-07-19

### Fixed

- **Docker build** — extend `npcSheetGenerated` socket type in `useSocket.ts` to include `system`, `portrait_url`, `sheet_name`, and `sheet_description`; TypeScript was rejecting the fields added in 1.6.1 and failing the production build

---

## [1.6.1] - 2026-07-19

SR6 polish: drain resistance, glitch feedback, Edge management, NPC sheet fixes, and name/description sync.

### Added

- **Drain resistance** — each spell row in the AWAKENED tab gains a yellow RES button (enabled when Drain Value and tradition attribute are set); clicking it rolls WIL + tradition attr, applies net drain to the Stun track, and overflows excess into Physical HP automatically
- **Glitch / Critical Glitch banner** — dice tray displays a pulsing yellow GLITCH or red CRITICAL GLITCH banner after any SR6 pool roll that qualifies; clears on the next roll
- **SR6 Edge management (admin)** — Admin Panel SR6 section adds REPLENISH ALL EDGE (resets every player's Edge to their max) and a per-player GIVE 1 EDGE button (online non-admin players only, capped at max)

### Fixed

- **NPC sheet system mismatch** — OPEN_SHEET now only shows when the linked sheet's system matches the active game system; a CWN sheet no longer surfaces under SR6 and vice versa
- **GENERATE_SHEET → OPEN_SHEET flip** — button switches immediately after generation without requiring the token window to be closed and reopened; `system` is now included in the `npcSheetGenerated` socket event
- **Edge pips not rendering** — pip display now uses the higher of current or max edge so pips appear even before `edge_max` has been explicitly saved
- **NPC sheet name/description sync** — editing name or description on an NPC sheet updates the linked map token label live (sheet → token); saving an enemy/friendly token with a changed name or description patches the linked sheet (token → sheet); generation already seeded both fields from the token

---

## [1.6.0] - 2026-07-18

Shadowrun 6E — third full game system, built entirely on the existing sheet/roll/attack architecture.

### Added

**Shadowrun 6E system**
- **SR6 character sheet** — 9 attributes (BOD–EDG), Essence/Magic/Resonance, 16 consolidated skills rolled as d6 pools, 4 weapon rows (DV / AR / mode / atk), Edge pips (spend-by-click, CP:R LUCK pattern), derived Physical/Stun monitors, initiative score and composure recomputed on every save
- **Pool dice engine** — new `pool` roll shape: pool size = attribute + skill (+mods), 5s and 6s are hits, glitch when half or more of the pool shows 1, critical glitch on a glitch with zero hits; results land in the dice tray as `N hits / M dice`
- **Two damage tracks** — Physical monitor lives on the token (HP bar as usual); Stun is a sheet track that clamps at the Stun Monitor and overflows the excess into Physical automatically, server-side
- **SR6 attacks** — one ATTACK button: attack pool, weapon Attack Rating compared to the target token's Armor Rating shifts DV ±1, damage applies to Physical with a "GM: soak BOD+ARMOR" prompt (soak stays manual per RAW-lite)
- **Auto-rolled defense** — defenders backed by a sheet dodge automatically (REA + INT pool, shown in the dice tray); net hits decide the hit and add to the DV; sheetless tokens don't defend
- **Stun bar in the health window** — SR6 health review shows the Stun track (cyan bar, red + overflow warning when full) under the Physical monitor, live-updating; served by a public two-number stun endpoint
- **AWAKENED / EMERGED tabs** — gated behind the new `sr6_awakened` and `sr6_emerged` house rules (spells/powers/tradition and complex forms/sprites)
- **SR6 NPC tiers** — Ganger / Street Tough / Shadowrunner / Prime Runner for GENERATE_SHEET, with consistent monitors, armor and weapon rows
- **SR6 sheet import** — attribute/skill aliases (BOD, AGI, cc, perc…), Edge max seeds current, plain-text stat block parser

### Changed

**Modularity pass**
- **Gated sheet tabs are data** — `GATED_TABS`/`hiddenTabsFor` config replaces per-system conditionals in the player sheet hook and the admin NPC window
- **One import mapper** — `makeMapFields` factory: CP:R / CWN / SR6 importers are now alias tables + numeric sets around a single shared loop
- **Shared attack scaffolding** — target lookup and `attackResult` emission extracted from the CWN and SR6 handlers; per-system attack code is rules only

---

## [1.5.1] - 2026-07-17

NPC portraits with a glitchy TV/CRT effect, stock headshot library, and token info window improvements.

### Added

**NPC portraits**
- **Stock headshot library** — 16 bundled NPC headshots (new art by **PaMuDA**) served from `frontend/public/npc-headshots/`; `GENERATE_SHEET` auto-assigns a random headshot to new NPC sheets
- **HEADSHOTS picker** — admin button on the NPC sheet window opens a `<  N/16  >` prev/next navigator to browse and assign any stock headshot; seeds to the current portrait when it's a stock image
- **`TvPortrait` component** — reusable, self-contained glitchy TV/CRT portrait effect (chromatic R/B fringe, scanlines, rolling refresh band, intermittent glitch jitter) usable on any portrait; `BracketPortrait` and the token info window both use it
- **FX toggle** — per-sheet `portrait_shadow_filter` field with an FX ■/□ button under the sheet portrait enables/disables the TV effect (on by default)
- **Public token identity route** — `GET /api/sheets/npcs/link-public/:location_id` returns sheet name + portrait only (no stats/description) for enemy and friendly tokens

### Changed

**Token info window**
- Title now reads `ID: {sheet name}` from the linked NPC sheet instead of `HOSTILE_NODE`
- Portrait from the linked sheet displays in the window with the TV effect
- `DATA_DESCRIPTION` pulls from the linked sheet's description (admin view); falls back to the data point's description
- All players (not just admin) now see a linked token's name and portrait; description and stats remain admin-only — the GM builds mystery manually by leaving a token unlinked or unnamed
- `EDIT_DATA_POINT` is hidden for tokens linked to a sheet — the sheet drives name/description
- `CHECK_HEALTH` now opens only the health window; the quick sheet card no longer auto-opens with it

---

## [1.5.0] - 2026-07-16

Cities Without Number (CWN) — second full game system, accessibility theme picker, and a major frontend deduplication pass.

### Added

**Cities Without Number system**
- **CWN character sheet** — 6 attributes with SWN modifier table (0/unset → neutral, not −2), 3 saving throws, 19 skills (2d6 plain sum), combat stats (BHB, AC as token-linked writable field), System Strain (current/max), conditions (Frail, auto-initiative), and a Deluxe tab (4 spell rows + summoning) gated behind the `cwn_deluxe` house rule
- **Armor section** — players enter BASE_AC + DEX_CAP + SHIELD_BONUS; `cwnEffectiveAc` computes and pushes the result to the token on every save; field stays hand-managed when armor is blank
- **CWN combat** — single ATTACK button (same UX as CP:R); 1d20 + BHB + skill + attr mod roll-to-hit vs target AC; damage roll + attr mod; trauma die checked against the defender's Trauma Target (default 6) — rating is the damage multiplier; shock damage on miss if target AC is low enough; all results land in the dice tray
- **Stabilize flow** — MORTALLY WOUNDED banner at 0 HP; clicking STABILIZE rolls the clicking user's 2d6 + Heal + INT mod vs DC 8 + rounds since downed (+ 2 without tools); on success: target becomes Frail and gains 1 HP after the dice animation completes; on failure: `rounds_since_downed` increments; allies see the STABILIZE button on the Health Review window (their Main Action per RAW)
- **FRAIL banner** — shown above 0 HP when the `frail` flag is set; CLEAR FRAIL button (GM-approved) clears it
- **STIM_HEAL** — field-healing shortcut adds +1 System Strain then heals; refuses with STRAIN MAXED (409) when at max
- **LONG REST** — admin panel button recovers 1 strain on every CWN sheet
- **Spell rows** — manual name/effect/damage/cost fields; per-row CAST button rolls damage if present, spends Effort, flags OVERCAST! if insufficient
- **CWN house rules** — `cwn_trauma` (default ON — gates trauma die and major-injury flow) and `cwn_deluxe` (default OFF — gates Deluxe tab); data-driven `HouseRulesPanel` component replaces both old bespoke IIFE blocks
- **CWN NPC tiers** — Warrior / Expert / Boss / Elite combat tiers + 3 Spirit tiers; each stamped with `trauma_target: 6`; NPC melee DV formula is system-specific (CP:R formula only for `cyberpunk_red`)
- **CWN sheet import** — alias mapping for all 19 skills, armor fields, spell rows, and `trauma_target`

**Accessibility — login theme picker**
- **Theme picker on login screen** — custom dropdown ("THEMES ∨") lets players change the UI theme before logging in; each option is styled in its own theme's primary colour
- Theme saved to `localStorage` immediately; written to `player_accounts.theme` on login
- Theme returned in the JWT payload and applied on every session without a re-login
- Logo scene glow, non-animated text, and version badge all follow the active theme
- Standalone sheet tab reads theme from the socket auth handshake (`currentTheme` prop) or `localStorage` fallback

### Changed

**Frontend deduplication**
- **`usePlayerSheet` hook** — extracted shared sheet state, debounced saves, house-rule fetches, and action emitters (roll / deathSave / stabilize / castSpell) from both `CharacterSheetWindow` and `SheetPage`; both surfaces now share one implementation and have full CWN feature parity
- **`SheetAttackPanel`** — unified component replaces the separate `CprAttackPanel` and `CwnAttackPanel`; driven by `ATTACK_PANEL_CONFIG` keyed by game system
- **`hasSheetCombat(system)`** — exported from `Sidebar.tsx`; all `gameSystem === 'cyberpunk_red' || gameSystem === 'cities_without_number'` checks in App and Sidebar replaced with a single capability predicate; adding ruleset N requires only one config entry
- **`HouseRulesPanel` component** — data-driven (accepts `HouseRuleDef[]`); CP:R and CWN house-rule panels are now one-liners

**Dice tray**
- Back-to-back broadcasts (e.g. to-hit + damage from a single attack) are now queued and played sequentially instead of overwriting each other; dice rolls play for 5 s, dice-less results (shock) for 0.8 s

### Fixed
- Unset stats (value 0) now map to modifier 0 under the SWN table — previously bucketed as ≤ 3 → −2
- AC on the character sheet now reads from and writes to the token's `melee_ac` / `ranged_ac` fields; unset token AC defaults to 10
- Health review window was resolving to the enemy's token when both the enemy and the player share the same owner; now prefers the `rhombus` shape
- Stabilize / death-save outcome (Frail flag, HP write, penalty) now applies after the dice animation completes (`DICE_ANIM_MS` delay), not before
- NPC tiers generated for non-CP:R systems no longer receive the CP:R melee-DV formula
- Trauma die now resolves against the defender's Trauma Target (default 6), not the weapon's rating; rating is the damage multiplier
- Version text on the login screen now uses the theme's `--green` colour with bold weight and glow

---

## [1.4.1] - 2026-07-14

### Fixed
- **App version fallback** — backend `/api/check-update` now reads the running version from `package.json` when the `APP_VERSION` env var is not set (manual installs and dev environments no longer show a false "update available" prompt)

---

## [1.4.0] - 2026-07-13

Cyberpunk RED character sheets: the full Phase 3-5 sheet system, making CP:R the first feature-complete game system.

### Added
- **Character sheet system** — template-driven sheets (one renderer, per-system templates); player window, admin view of any player/NPC sheet, standalone browser tab (`?sheet=true`), quick-sheet card, portrait upload with TV-glitch effect, segmented HP bar (green/yellow/red)
- **Server-authoritative rolls** — stat/skill rolls resolve against the stored sheet (exploding CP:R check die); results land in the dice tray and history
- **CP:R combat flow** — single ATTACK button; weapon picker from structured sheet weapon rows (name/DMG/skill/ROF); to-hit vs token DV; aimed shots (−8, head, ×2 damage through armor); damage auto-rolled, soaked by defender SP, armor ablation on penetration; damage writes through to token HP; attack animation follows the weapon type (melee/ranged)
- **SP SHIELD** — defender's shield intercepts damage first and breaks down point-for-point; overflow soaks against location SP
- **Critical injuries** — two+ max-face damage dice trigger +5 direct damage (ignores armor/shield) and prompt the GM to roll the book's injury table (table not embedded)
- **Death saves** — MORTALLY WOUNDED banner at 0 HP with DEATH SAVE button; 1d10 + escalating penalty vs BODY (natural 10 always fails); penalty resets on healing above 0
- **Seriously Wounded** — banner at ≤ threshold HP; −2 to all checks applied server-side (−4 while mortally wounded)
- **Armor penalty** — heavy-armor stat penalty applied to all REF/DEX-keyed checks and attacks
- **LUCK on rolls** — arm pips on the sheet (declared before the roll, per RAW) for a flat bonus on the next roll; spend is capped/decremented server-side; attack panel has its own LUCK selector
- **House rules panel** (ADMIN → TTRPG_SYSTEM, staged APPLY/REVERT) — `MELEE_DV TAKE-10` (10 + DEX + Evasion instead of 6 +) and `LUCK BONUS ALSO NEGATES NAT-1` (also unlocks a dedicated 1-LUCK fumble shield); rules apply live via settingsUpdated
- **LUCK pips + admin reset** — hexagonal pips on the sheet header; RESET_ALL_LUCK in the admin panel restores every player to max
- **Humanity → EMP** — editing Humanity recomputes current EMP (= Humanity ÷ 10) on every write path (template-declared derived fields)
- **NPC library** — create/delete NPC sheets, folders with MOVE control, ATTACH sheet to a token, OPEN full sheet editor; NPC sheets mirror their linked token's HP live
- **Leveled NPC generation** — GENERATE_SHEET takes a per-system tier (CP:R: MOOK/SKILLED/PRO/ELITE) seeding stats, skills, armor, weapons, token HP and DVs; melee DV computed from the sheet (6/10 + DEX + Evasion), GM can override via EDIT_DV
- **Sheet import** — IMPORT on every sheet window: fillable-PDF form extraction, JSON paste, or stat-block text; per-system alias mapping with preview before apply; linked fields (HP/cash) refused with explanation
- **Token defense per system** — MELEE_AC/RANGED_AC labels become MELEE_DV/RANGED_DV under CP:R; CP:R hides the two-button melee/ranged flow behind one ATTACK button
- **OPEN_SHEET on token windows** — players open their own sheet from their token; admins open any player's or NPC's sheet from any token
- **`npm run dev` (backend)** — nodemon auto-restart so backend code changes apply without manual restarts

### Changed
- **TTRPG_SYSTEM panel** moved above CURRENCY_ICON in the admin panel; SHEETS list removed
- **Sheet UX polish** — placeholders (ghost example text) on all free-form fields, upload hint bar attached under the portrait, weapon rows replace the free-text weapons area (notes field retained), CUR ≤ MAX clamping on paired fields (frontend + server)
- **CHECK_HEALTH window** — now resolves NPC tokens and tracks live HP by token id (was frozen at open and player-only)

### Fixed
- **NPC armor ignored in attacks** — defender sheet lookup branched on token owner instead of token type, so enemy tokens (which carry an owner) never found their linked NPC sheet; SP always read 0
- **DV edits not reflected** — EDIT_DV saved correctly but the token window showed the stale snapshot until reopen
- **Death save / FIRE appearing dead** — stale backend process; mitigated permanently by the new `npm run dev` watcher

### Tests
- 377 backend / 574 frontend — new suites: `cpr_attack` (to-hit, armor, shield, crits, LUCK, death saves), `sockets.deathsave` (socket integration: death saves, NPC SP, import apply, tiered generation, fumble-shield gating), `sheet_import` (PDF/JSON/text extraction + mapping), `npc_tiers`, plus renderer/library/import-dialog coverage

---

## [1.3.1] - 2026-07-08

### Added
- **Health in broadcast info card** — when the admin clicks a player/enemy/friendly token in broadcast mode, the spectator info card now shows the heart monitor (animated EKG, flatlines at 0 HP) and injury map (body silhouette with red zone overlays, BLIND/BLEEDING flags); injury map only appears when injuries are present
- **RETURN_TO_ORIGIN button** — added to the top of the Quick Access menu; smoothly flies the camera back to world center

### Fixed
- **Broadcast zoom direction** — spectator camera was zooming toward screen center instead of the admin's cursor; fixed by deriving `lookAt` from the camera's actual forward direction rather than the orbit pivot, which `dollyToCursor` does not update
- **Dice roll broadcast delay** — spectator overlay was showing roll results immediately; now waits the same 5-second animation delay as the roller's own DiceTray
- **AC hidden from non-admin players** — the attack banner in the DiceMenu and the rhombus info window no longer show AC value or roll threshold to non-admin players; admins still see full detail

---

## [1.3.0] - 2026-07-08

### Added
- **PLAYERS panel in admin dashboard** — primary admin can grant or revoke temporary admin access to online players directly from the admin panel; offline players are listed but cannot be granted access
- **Custom confirm modals** — replaced all browser `confirm()` dialogs (PURGE_ALL_WATER, PURGE_CHAT_HISTORY, PURGE_ROLL_HISTORY) with consistent in-app modals
- **CUSTOM_STRUCTURE dashboard** — renamed JOIN_STRUCTURE to CUSTOM_STRUCTURE with updated copy explaining prefab structure classification
- **Non-admin health view** — non-admin players see only the heartbeat monitor and injury map when reviewing a token's health; HP numbers are hidden

### Changed
- **UI label clarity pass** — ACCESS_CODE → PASSWORD (all forms), JOIN_STRUCTURE → CUSTOM_STRUCTURE, GEOMETRY_PROTOCOLS → TOKEN_PROTOCOLS, all rhombus/beacon labels updated to TOKEN_*, INITIALIZE_RHOMBUS → PLACE_MY_TOKEN, and many more across Sidebar, AdminPanel, BankWindows, and UpdateModal
- **CUSTOM_SIGNS button** — moved below all `+` placement buttons and prefixed with `+` for consistency
- **Admin panel section order** — SIDEWALKS/SIGNAGE/SIGN_DENSITY moved above CURRENCY_ICON; BANK_SOUNDS grouped with CURRENCY section
- **CURRENT_SELECTION panel** — repositioned above `+ ADD_NEW_STRUCTURE` with equal padding for better visibility

### Fixed
- **Stale `elevatedUsers` bug** — `revokeEditing` and `editingFinished` now remove the user from `elevatedUsers`; previously a grant→revoke→re-request cycle gave full admin instead of an edit window
- **Stale `pendingRequests` bug** — `editingApproved` and `editingDenied` now broadcast request removal to all clients; newly-promoted temp admins no longer inherit accumulated edit requests from earlier in the session

### Tests
- `backend/__tests__/sockets.editing.test.js` — 13 cases covering approveEditing, revokeEditing, editingFinished, grant/revoke elevated access, and regression scenarios
- `frontend/src/hooks/__tests__/useSocket.pendingRequests.test.ts` — 9 cases covering pendingRequests state transitions and the stale-request regression

---

## [1.2.4] - 2026-07-07

### Added
- **Animated 3D login logo** — `LogoScene` component renders a Three.js hex badge with wireframe skyline, spinning octahedron gem, and CITY_NET text label above the login panel
- **`LogoScene.tsx`** — standalone Three.js scene (no react-three-fiber) with auto-rotation, gem bob animation, and green glow drop-shadow matching the app's CSS variables

### Changed
- **Password field labels** — `ACCESS_CODE` / `CONFIRM_ACCESS_CODE` renamed to `PASSWORD` / `CONFIRM_PASSWORD` on login, register, and password reset screens for clarity

---

## [1.2.3] - 2026-07-07

### Added
- **Silent update notification modal** — admins see a draggable `SYSTEM_UPDATE` popup on login when a new version is available; supports UPDATE NOW, REMIND ME LATER (session), and SKIP VERSION (persistent)
- **Docker vs manual install detection** — update modal shows one-click update for Docker installs; manual install users are directed to install instructions instead
- **`GET /api/version` endpoint** — lightweight no-auth endpoint returning the running version; used for post-update polling without hitting Docker Hub

### Fixed
- **Post-update page reload** — frontend now polls `/api/version` after triggering an update and reloads only when the version changes, eliminating stuck "Update in progress" state
- **Nginx cache-busting** — `index.html` served with `Cache-Control: no-cache` so JS bundles always reload after an update
- **Helper container path resolution** — `docker compose` helper mounts `hostWorkingDir:/project` and uses `--project-directory /project`, fixing cross-OS path failures on Windows hosts
- **`WATCHTOWER_API_TOKEN` removed from required env vars** — no longer triggers missing env var warning banner on admin login

### Changed
- **Button hover/active states standardized** — global `button:hover` applies `filter: brightness(1.4)` across all buttons; colored variants (danger, enemy, friendly, deploy, map save/load) use CSS classes instead of inline style overrides
- Skip version and remind-later state is independent of the manual Check for Updates button in the nav panel — skipping the modal never blocks the sidebar update flow

---

## [1.2.2] - 2026-07-06

### Fixed
- **Update polling condition** — poll now compares running version against `originalCurrent` (captured before update), not against Docker Hub `latest`; fixes stale comparison when multiple versions exist on Docker Hub

---

## [1.2.1] - 2026-07-06

### Fixed
- **One-click in-app update** — admin panel now has a CLICK TO UPDATE button; no SSH required for future updates
- **APP_VERSION baked into Docker image** — version is now embedded at build time so all users see accurate version info regardless of their local docker-compose.yml

---

## [1.2.0] - 2026-07-06

### Fixed
- **APP_VERSION sync in release workflow** — Docker images now automatically deploy with APP_VERSION matching package.json version, eliminating false "update available" notifications

---

## [1.1.9] - 2026-07-06

### Added
- **Docker Hub version checking** — admin panel button queries Docker Hub for new versions
- **GitHub Actions auto-tagging** — release workflow now tags images with version numbers from package.json
- **PR template with checklists** — ensures version bumps and env var updates before merging

### Changed
- Watchtower removed in favor of manual Docker Hub pulling and GitHub Actions workflow
- README reorganized into Docker vs Manual setup paths with clear instructions
- Added Windows PowerShell command variants for cross-platform support

---

## [1.1.8] - 2026-07-05

### Added
- **UPGRADE.md** — comprehensive upgrade guide with step-by-step instructions for pulling new versions from Docker Hub
- **Env var status check** on admin login — admins get an in-app warning if critical environment variables are missing
- `GET /api/admin/env-status` endpoint — returns list of missing required env vars

### Fixed
- Backend startup now validates required env vars and logs helpful warnings if any are missing
- Removed stale root-level `.env.example` to eliminate confusion (canonical location is `backend/.env.example`)

---

## [1.1.7] - 2026-07-05

### Added
- Manual **Check for update** button in the CITY_NET system info panel (primary admin only) — triggers Watchtower on demand via its HTTP API
- **CHANGELOG.md** added to the repo
- Changelog link in the system info panel
- **DuckDNS** support — optional `duckdns` service in `docker-compose.yml` keeps your subdomain pointed at your current IP automatically
- **Configurable host port** via `APP_PORT` env var (default `80`) — change to `8080` or any port your ISP allows; players connect to `http://yourcity.duckdns.org:APP_PORT`
- **IPv6 LAN direct connect** documented — players on the same network can connect via `http://[ipv6-address]` with no port forwarding
- Let's Encrypt / Certbot HTTPS instructions added to README for DuckDNS setups
- `DUCKDNS_SUBDOMAINS`, `DUCKDNS_TOKEN`, `TZ`, and `APP_PORT` added to `.env.example`

### Fixed
- Build failure in Docker (`tsc -b` exit code 2) — `viewSettingsUpdated` socket type was missing `renderSidewalks`

---

## [1.0.7] - 2026-07-05

### Fixed
- Custom sign position now saves correctly after using the Move gizmo — replaced unreliable `dragging-changed` event detection with an explicit **UPDATE SIGN POSITION** button
- SAVE CHANGES on a sign now reads the mesh's actual position (not stale form values) so moving then saving no longer reverts on reload
- Signs are now scoped to saved maps — they save with the map and restore/clear on load/clear
- Signs no longer travel between maps on load
- Custom signs and auto-generated building signage now render in front of traffic (renderOrder fix)
- Cleared `signMesh` and `selectedSignId` on logout to prevent stale TransformControls state
- Removed X/Y/Z coordinate fields from the custom signs panel — position is managed via the Move gizmo

### Changed
- Sign transform controls now activate explicitly via MOVE / ROTATE buttons rather than auto-attaching on selection
- Added `signs_data` column to `saved_maps` table

---

## [1.0.6] - 2026-06

### Added
- Custom signs: CRT/TV shader filter with per-sign intensity control
- Custom signs: preset sign images and image URL rendering
- Custom signs: multi-line support with per-line font size
- Custom signs: free 3D transform gizmo — move and rotate selected sign in scene
- Custom signs: camera-center placement and real-time rotation slider
- Custom signs: font selector and remote font uploader
- Auto-signage on buildings with neon, billboard, and poster variants
- Sidewalk pavement rings around structures
- Road sidewalks toggle
- View settings (sidewalks, signage) broadcast to all connected clients

### Fixed
- Sign transform mode prop wiring
- Font upload now surfaces actual server errors
- Jitter sign positions along building face with overlap check

---

## [1.0.5] - 2026-05

### Added
- Watchtower automatic update checks at 4 AM daily
- Manual Docker Hub release workflow with image tags
- NAV_OS version driven from `package.json` via Vite define
- GitHub Actions CI pipeline

### Fixed
- Watchtower Docker socket path for Windows hosts (`//var/run/docker.sock`)
- Watchtower schedule corrected from every-30s to 4 AM cron

---

## [1.0.4] - 2026-04

### Added
- Ghost traffic drives overpasses with head/tail-light styling
- Road eraser dashboard with segment, path, and purge-all tools (purge-roads)
- Overpass split start/end ramp length controls
- WASD/arrow key camera pan while drawing roads or overpasses
- Continuous mitered ribbon road geometry with undo
- Ko-fi widget in sidebar

### Fixed
- Overpass-to-overpass connectivity, snap joins, and undo support
- Overpass ramp length persistence (`ramp_length_start`/`ramp_length_end`)
- Traffic car rendering above road surface; ramp length max 160
- Road segment chaining into full streets for smooth traffic fade
- Camera pan speed and WASD direction lerping
- `rampLength=0` holds full height at both ends

---

## [1.0.3] - 2026-03

### Added
- CRT scanline effects and per-theme gradients
- Themes palette with 7 themes wired to canvas, grid, buildings, and dice tray
- Water body persistence with map save/load/clear
- Overpass persistence with map save/load/clear
- Frontend hook extraction: `useMapData`, `useSocket`, `useApi`
- 52 frontend tests (threeHelpers, useApi, themes); 35 music tests; 28 battle map tests

### Fixed
- Theme colors applied to 3D components
- Camera dolly action for scroll-wheel zoom
- Overpass renderer preview and geometry core

---

## [1.0.2] - 2026-02

### Added
- Radio feed with volume mixer (separate BG and MUSIC sliders)
- Attack animations — Phase 1–5: AC fields, attack UI, socket wiring, hit/miss animations
- ARMOR_CLASS fields in GEOMETRY_PROTOCOLS menu
- Streamer mode: director panel, broadcast overlay, spectator socket role, camera sync
- Ping system with shadow outlines and Q-key shortcut
- Measurement tool with real-time drawing and `isFinal` relay
- Player name tags with hover/selection visibility and occlusion
- Secure Mode: player account auth with admin-approval registration flow
- Admin-approved password reset flow
- NPC impersonation in global chat
- Chat V2: context menus, PM tabs, NPC puppeting
- Admin temporary delegation via global chat
- `CHECK_HEALTH` button on player rhombus info window
- High roller notification persisted to DB (fires once only)

### Fixed
- Radio feed: master mute, stale socket closure, double-click to load track
- Attack: ARMOR_CLASS label rename, AC hidden from non-owners
- Streamer: battle map camera sync, zoom broadcast, active user roster on join
- Bank animations suppressed when closed; sounds suppressed over login chime
- HP clamp when max is lowered below current
- Socket reconnect with `playerToken` in Secure Mode
- Player info window status for online players with no beacon

---

## [1.0.1] - 2025-12

### Added
- CITY_NET // BANK and admin banking dashboards
- Player rhombus path animation and battle map dedup
- Injury tracking panel with body hit zones (major injuries)
- Health review window for other players (read-only)
- Battle map image upload (25 MB limit)
- Battle map active indicator (pulsating cross-swords)
- Friendly NPC rhombuses
- Custom structure cross-map library (`JOIN_STRUCTS`)
- District management UI and backend
- Admin approval workflow for temporary editing access
- Map Manager restricted to primary admin
- Custom cinematic modals replacing all `window.confirm`/`window.alert` calls

### Fixed
- Battle map floor sync, camera orientation, rhombus scaling
- Rhombus fade animation race condition
- Bank `-0.00` display and icon coloring
- Map load preserving `map_scale_multiplier`
- Structure deletion cleaning up associated battle maps and uploads
- NPC race condition on startup

---

## [1.0.0] - 2025-11

### Added
- Initial Docker containerized deployment (backend + frontend + Watchtower)
- Procedural city generation with themed building layouts (Corpo, Urban, Industrial, Slums)
- Interactive Draw a City mode
- Road network with instanced geometry and spatial grid
- Admin and player role system with JWT auth
- Saved maps (save / load / clear)
- Dice tray with physics
- Battle map system with floor support
- Player rhombuses with drag, overlap X-ray, and health tracking
- Enemy and friendly rhombus deployment
- Global and private chat
- Measurement tool
- Tree placer tool
- Custom structure editor and premade structure picker
- Water bodies with procedural shader
- FPS counter
