//variables
const saveKey = "musicQuizSongs";
const idLength = 11; // every YouTube video id is 11 characters
const linkMarkers = ["v=","youtu.be/","/shorts/","/embed/","/live/"]; // the id sits straight after one of these
const noDifficulty = "none";
const lineSplitter = "|"; // sits between the link, the name and the difficulty on an import line
const exportName = "music-quiz-songs.txt";
const difficulties = [
	{name:"easy",share:30},
	{name:"medium",share:25},
	{name:"hard",share:20},
	{name:"insane",share:15},
	{name:"extreme",share:10}
];
const percent = 100;
const defaults = {
	songCount:10,
	clipSeconds:10,
	guessSeconds:5,
	answerSeconds:8,
	considersDifficulty:false,
	isHandsFree:true,
	keepsPlaying:true
};
const settings = {};
const cooldownSeconds = 3;
const loadMaxSeconds = 15; // a song that is still not ready this long after it began loading is given up on
const poolSize = 4; // how many YouTube players there are: one for the song that is on, the rest loading the songs coming up
const seekRetrySeconds = 2; // ask for the jump to the random spot again if it has not happened by then
const frontLayer = 2;
const backLayer = 1;
const second = 1000;
const tickLength = 100; // milliseconds between ticks
const noStart = -1;
const screens = ["library","setup","quiz","over"];
const boxes = [];
const songs = [];
const slots = []; // one per YouTube player, each holding the song it is loading or playing
let queue = [];
let skippedSongs = []; // took too long to load
let brokenSongs = []; // YouTube would not play them
let removedSongs = []; // taken out with the Remove button
let page = "library";
let phase = "cooldown"; // cooldown, loading, clip, guess, answer
let songIndex = 0;
let timeLeft = 0;
let loadIndex = 0; // the next song in the queue that has not been given a player yet
let timer;
let activeSlot; // the slot of the song that is on right now
let player; // that slot's player
let isApiReady = false;
let hasSlots = false;
let isRunning = false;
let isPaused = false;
let msgContent = ``;

//elements
const msgDisplay = document.querySelector("#msgDisplay");
const linkInput = document.querySelector("#linkInput");
const nameInput = document.querySelector("#nameInput");
const difficultyInput = document.querySelector("#difficultyInput");
const importInput = document.querySelector("#importInput");
const songCountDisplay = document.querySelector("#songCountDisplay");
const songList = document.querySelector("#songList");
const countInput = document.querySelector("#countInput");
const clipInput = document.querySelector("#clipInput");
const guessInput = document.querySelector("#guessInput");
const answerInput = document.querySelector("#answerInput");
const difficultyTick = document.querySelector("#difficultyTick");
const handsFreeTick = document.querySelector("#handsFreeTick");
const keepPlayingTick = document.querySelector("#keepPlayingTick");
const progressDisplay = document.querySelector("#progressDisplay");
const players = document.querySelector("#players");
const cover = document.querySelector("#cover");
const statusDisplay = document.querySelector("#statusDisplay");
const countDisplay = document.querySelector("#countDisplay");
const answerDisplay = document.querySelector("#answerDisplay");
const answerNoteDisplay = document.querySelector("#answerNoteDisplay");
const overDisplay = document.querySelector("#overDisplay");
const recapList = document.querySelector("#recapList");
const skippedDisplay = document.querySelector("#skippedDisplay");
const brokenDisplay = document.querySelector("#brokenDisplay");
const removedDisplay = document.querySelector("#removedDisplay");
for(const screen of screens){
	boxes.push(document.querySelector(`#${screen}`));
}

//buttons
const pauseButton = document.querySelector("#pauseButton");
const replayButton = document.querySelector("#replayButton");
const removeButton = document.querySelector("#removeButton");
const buttons = [
	{tag:"libraryButton",func:openLibrary},
	{tag:"setupButton",func:openSetup},
	{tag:"addButton",func:addSong},
	{tag:"importButton",func:importSongs},
	{tag:"exportButton",func:exportSongs},
	{tag:"startButton",func:startQuiz},
	{tag:"pauseButton",func:pauseQuiz},
	{tag:"replayButton",func:replayClip},
	{tag:"nextButton",func:nextStep},
	{tag:"removeButton",func:removeChosen},
	{tag:"quitButton",func:openSetup},
	{tag:"againButton",func:openSetup}
];

//show all
function show(){
	for(const box of boxes){
		box.style.display = box.id===page?"block":"none";
	}
	msgDisplay.textContent = msgContent;
	if(page==="library"){
		showSongs();
	}
	if(page==="quiz"){
		showQuiz();
	}
	if(page==="over"){
		showRecap();
	}
}

//show songs function, draws one row per song in the library
function showSongs(){
	songCountDisplay.textContent = `${songs.length} songs in the library`;
	songList.innerHTML = ``;
	for(let i=0;i<songs.length;i++){
		const song = songs[i];
		const row = document.createElement("li");
		row.className = "songRow";

		const nameText = document.createElement("span");
		nameText.className = "songName";
		nameText.textContent = song.name;
		row.appendChild(nameText);

		const picker = document.createElement("select");
		fillPicker(picker);
		picker.value = song.difficulty;
		picker.addEventListener("change",function(){changeDifficulty(i,picker.value)});
		row.appendChild(picker);

		const removeButton = document.createElement("button");
		removeButton.textContent = `Remove`;
		removeButton.addEventListener("click",function(){removeSong(i)});
		row.appendChild(removeButton);

		songList.appendChild(row);
	}
}

//show quiz function, draws the song that is on right now
function showQuiz(){
	const song = queue[songIndex];
	const secondsLeft = Math.ceil(timeLeft/second);
	let statusContent = ``;
	let countContent = `${secondsLeft}`;
	let noteContent = ``;
	switch(phase){
		case "cooldown":
			statusContent = `GET READY`;
			break;
		case "loading":
			statusContent = `LOADING`;
			countContent = ``;
			break;
		case "clip":
			statusContent = `LISTEN`;
			break;
		case "guess":
			statusContent = `GUESS`;
			break;
		case "answer":
			noteContent = settings.isHandsFree?`Next song in ${secondsLeft}`:`Press Next for the next song`;
			break;
	}
	if(isPaused){
		statusContent = `PAUSED`;
		noteContent = `Paused`;
	}
	const difficultyNote = settings.considersDifficulty?`, ${song.difficulty}`:``;
	progressDisplay.textContent = `Song ${songIndex+1} of ${queue.length}${difficultyNote}`;
	cover.style.display = phase==="answer"?"none":"flex";
	//the player of the song that is on sits in front of the others, so it is the one seen when the cover lifts
	for(const slot of slots){
		slot.box.style.zIndex = slot===activeSlot?frontLayer:backLayer;
	}
	statusDisplay.textContent = statusContent;
	countDisplay.textContent = countContent;
	answerDisplay.textContent = phase==="answer"?song.name:``;
	answerNoteDisplay.textContent = noteContent;
	pauseButton.textContent = isPaused?`Resume`:`Pause`;
	replayButton.disabled = phase!=="guess";
	removeButton.disabled = phase==="cooldown"||phase==="loading";
}

//show recap function, lists every answer once the quiz is over
function showRecap(){
	const leftOut = skippedSongs.concat(brokenSongs,removedSongs);
	const playedCount = queue.length-leftOut.length;
	overDisplay.textContent = `That was all ${playedCount} songs`;
	recapList.innerHTML = ``;
	for(const song of queue){
		if(leftOut.includes(song)){
			continue;
		}
		const row = document.createElement("li");
		row.textContent = song.name;
		recapList.appendChild(row);
	}
	skippedDisplay.textContent = getNote(`Skipped because they took too long to load`,skippedSongs);
	brokenDisplay.textContent = getNote(`Removed from the library because YouTube would not play them`,brokenSongs);
	removedDisplay.textContent = getNote(`Removed from the library by you`,removedSongs);
}

//get note function, returns a label followed by the names of the songs in a list, or empty text if the list is empty
function getNote(label,list){
	if(list.length===0){
		return ``;
	}
	const names = [];
	for(const song of list){
		names.push(song.name);
	}
	return `${label}: ${names.join(", ")}`;
}

//functions

//get difficulty names function, returns every choice a song's difficulty can be
function getDifficultyNames(){
	const names = [noDifficulty];
	for(const difficulty of difficulties){
		names.push(difficulty.name);
	}
	return names;
}

//fill picker function, puts the difficulty options into a select
function fillPicker(picker){
	for(const name of getDifficultyNames()){
		const option = document.createElement("option");
		option.value = name;
		option.textContent = name;
		picker.appendChild(option);
	}
}

//fill settings function, puts the default values on the setup screen
function fillSettings(){
	countInput.value = defaults.songCount;
	clipInput.value = defaults.clipSeconds;
	guessInput.value = defaults.guessSeconds;
	answerInput.value = defaults.answerSeconds;
	difficultyTick.checked = defaults.considersDifficulty;
	handsFreeTick.checked = defaults.isHandsFree;
	keepPlayingTick.checked = defaults.keepsPlaying;
}

//get number function, returns the whole number typed into an input, or the fallback if it is no good
function getNumber(input,min,fallback){
	const value = Math.floor(Number(input.value));
	if(Number.isNaN(value)||value<min){
		return fallback;
	}
	return value;
}

//read settings function, copies the setup screen into settings
function readSettings(){
	const countMin = 1;
	const clipMin = 1;
	const guessMin = 0;
	const answerMin = 1;
	settings.songCount = getNumber(countInput,countMin,defaults.songCount);
	settings.clipSeconds = getNumber(clipInput,clipMin,defaults.clipSeconds);
	settings.guessSeconds = getNumber(guessInput,guessMin,defaults.guessSeconds);
	settings.answerSeconds = getNumber(answerInput,answerMin,defaults.answerSeconds);
	settings.considersDifficulty = difficultyTick.checked;
	settings.isHandsFree = handsFreeTick.checked;
	settings.keepsPlaying = keepPlayingTick.checked;
}

//get video id function, returns the id out of a YouTube link, or empty text if there is none
function getVideoId(link){
	for(const marker of linkMarkers){
		if(link.includes(marker)){
			return (link.split(marker)[1]).slice(0,idLength);
		}
	}
	return ``;
}

//save songs function
function saveSongs(){
	localStorage.setItem(saveKey,JSON.stringify(songs));
}

//load songs function
function loadSongs(){
	const saved = localStorage.getItem(saveKey);
	if(saved===null){
		return;
	}
	for(const song of JSON.parse(saved)){
		songs.push(song);
	}
}

//get add problem function, returns why a song cannot go in the library, or empty text if it can
function getAddProblem(videoId,name){
	if(videoId.length!==idLength){
		return `That does not look like a YouTube video link`;
	}
	if(name===``){
		return `Give the song a name, it is the answer shown in the quiz`;
	}
	for(const song of songs){
		if(song.videoId===videoId){
			return `That video is already in the library as ${song.name}`;
		}
	}
	return ``;
}

//add song function
function addSong(){
	const link = linkInput.value.trim();
	const name = nameInput.value.trim();
	const videoId = getVideoId(link);
	msgContent = getAddProblem(videoId,name);
	if(msgContent!==``){
		show();
		return;
	}
	songs.push({link:link,videoId:videoId,name:name,difficulty:difficultyInput.value});
	saveSongs();
	linkInput.value = ``;
	nameInput.value = ``;
	show();
}

//import songs function, adds every line of the import box that is written as link | name, or link | name | difficulty
function importSongs(){
	const lines = importInput.value.split("\n");
	const difficultyNames = getDifficultyNames();
	let addedCount = 0;
	let skippedCount = 0;
	for(const line of lines){
		if(line.trim()===``){
			continue;
		}
		const parts = line.split(lineSplitter);
		const link = parts[0].trim();
		//a difficulty on the end is taken off first, so it does not end up in the name
		let difficulty = noDifficulty;
		const lastPart = parts[parts.length-1].trim();
		if(parts.length>2&&difficultyNames.includes(lastPart)){
			difficulty = lastPart;
			parts.pop();
		}
		const name = parts.slice(1).join(lineSplitter).trim(); // everything after the link, in case the name has a splitter in it
		const videoId = getVideoId(link);
		if(getAddProblem(videoId,name)!==``){
			skippedCount++;
			continue;
		}
		songs.push({link:link,videoId:videoId,name:name,difficulty:difficulty});
		addedCount++;
	}
	saveSongs();
	importInput.value = ``;
	msgContent = `Added ${addedCount} songs, skipped ${skippedCount} that were already in or not written as link | name`;
	show();
}

//export songs function, saves the whole library as a text file that the import box can read back
function exportSongs(){
	if(songs.length===0){
		msgContent = `There are no songs to export yet`;
		show();
		return;
	}
	const lines = [];
	for(const song of songs){
		lines.push(`${song.link} ${lineSplitter} ${song.name} ${lineSplitter} ${song.difficulty}`);
	}
	//the browser saves a file when a link to it with a download name is clicked, so one is made and clicked here
	const file = new Blob([lines.join("\n")],{type:"text/plain"});
	const fileLink = document.createElement("a");
	fileLink.href = URL.createObjectURL(file);
	fileLink.download = exportName;
	fileLink.click();
	URL.revokeObjectURL(fileLink.href);
	msgContent = `Exported ${songs.length} songs to ${exportName}`;
	show();
}

//remove song function
function removeSong(index){
	songs.splice(index,1);
	saveSongs();
	show();
}

//change difficulty function
function changeDifficulty(index,difficulty){
	songs[index].difficulty = difficulty;
	saveSongs();
	show();
}

//open library function
function openLibrary(){
	stopQuiz();
	msgContent = ``;
	page = "library";
	show();
}

//open setup function
function openSetup(){
	stopQuiz();
	msgContent = ``;
	page = "setup";
	show();
}

//shuffle function, returns a copy of a list in a random order
function shuffle(list){
	const shuffled = list.slice();
	for(let i=shuffled.length-1;i>0;i--){
		const j = Math.floor(Math.random()*(i+1));
		const held = shuffled[i];
		shuffled[i] = shuffled[j];
		shuffled[j] = held;
	}
	return shuffled;
}

//get available songs function, returns the songs a quiz with these settings can use
function getAvailableSongs(){
	const available = [];
	for(const song of songs){
		if(settings.considersDifficulty&&song.difficulty===noDifficulty){
			continue;
		}
		available.push(song);
	}
	return available;
}

//get shares function, returns how many songs each difficulty should get out of count
function getShares(count){
	const shares = [];
	let total = 0;
	for(const difficulty of difficulties){
		const share = Math.floor((count*difficulty.share)/percent);
		shares.push(share);
		total+=share;
	}
	//rounding down can leave a few over, so hand them out from easy upwards
	for(let i=0;total<count;i++){
		shares[i%shares.length]++;
		total++;
	}
	return shares;
}

//build queue function, returns the songs for one quiz in the order they will play
function buildQueue(count){
	const available = shuffle(getAvailableSongs());
	if(!settings.considersDifficulty){
		return available.slice(0,count);
	}

	//one list of songs per difficulty, in the same order as difficulties
	const tiers = [];
	for(const difficulty of difficulties){
		const tier = [];
		for(const song of available){
			if(song.difficulty===difficulty.name){
				tier.push(song);
			}
		}
		tiers.push(tier);
	}

	//a difficulty without enough songs passes what it is missing to the one below
	const shares = getShares(count);
	let missing = 0;
	for(let i=tiers.length-1;i>=0;i--){
		shares[i]+=missing;
		missing = 0;
		if(shares[i]>tiers[i].length){
			missing = shares[i]-tiers[i].length;
			shares[i] = tiers[i].length;
		}
	}

	//still missing some after easy, so top up with whatever is left, easiest first
	for(let i=0;i<tiers.length;i++){
		while(missing>0&&shares[i]<tiers[i].length){
			shares[i]++;
			missing--;
		}
	}

	const picked = [];
	for(let i=0;i<tiers.length;i++){
		for(const song of tiers[i].slice(0,shares[i])){
			picked.push(song);
		}
	}
	return picked;
}

//start quiz function
function startQuiz(){
	readSettings();
	const availableCount = getAvailableSongs().length;
	msgContent = ``;
	if(!isApiReady){
		msgContent = `YouTube has not loaded. Check the internet connection and refresh the page.`;
		show();
		return;
	}
	if(availableCount===0){
		msgContent = settings.considersDifficulty?`No songs have a difficulty yet, set some in the library first`:`Add some songs to the library first`;
		show();
		return;
	}
	if(settings.songCount>availableCount){
		settings.songCount = availableCount;
		msgContent = `Only ${availableCount} songs fit these settings, so this quiz is ${availableCount} long`;
	}
	queue = buildQueue(settings.songCount);
	skippedSongs = [];
	brokenSongs = [];
	removedSongs = [];
	songIndex = 0;
	loadIndex = 0;
	isPaused = false;
	page = "quiz";
	if(!hasSlots){
		createSlots();
	}
	if(!isRunning){
		timer = setInterval(tick,tickLength);
		isRunning = true;
	}
	startCooldown();
	show();
}

//stop quiz function, stops the clock and the music
function stopQuiz(){
	clearInterval(timer);
	isRunning = false;
	isPaused = false;
	for(const slot of slots){
		emptySlot(slot);
	}
	show();
}

//create slots function, builds the YouTube players, each in its own box inside #players
function createSlots(){
	for(let i=0;i<poolSize;i++){
		const box = document.createElement("div");
		box.className = "playerSlot";
		const target = document.createElement("div"); // YouTube swaps this for the player itself
		target.id = `player${i}`;
		box.appendChild(target);
		players.appendChild(box);
		const slot = {box:box,player:null,isReady:false,song:null,isLoaded:false,clipStart:noStart,loadTime:0,seekTime:0};
		slot.player = new YT.Player(target.id,{
			width:"100%",
			height:"100%",
			playerVars:{controls:0,disablekb:1,playsinline:1,rel:0},
			events:{onReady:readySlot,onError:removeBroken}
		});
		slots.push(slot);
	}
	hasSlots = true;
}

//get slot function, returns the slot whose player or song matches, or null if none does
function getSlot(key,value){
	for(const slot of slots){
		if(slot[key]===value){
			return slot;
		}
	}
	return null;
}

//ready slot function, YouTube calls this once a player can take orders
function readySlot(event){
	getSlot("player",event.target).isReady = true;
	show();
}

//empty slot function, stops a slot's player and frees it for another song
function emptySlot(slot){
	if(slot.isReady){
		slot.player.stopVideo();
	}
	slot.song = null;
	slot.isLoaded = false;
	slot.clipStart = noStart;
	slot.loadTime = 0;
	slot.seekTime = 0;
}

//fill slots function, gives each free player the next song coming up, so it loads ahead of its turn
function fillSlots(){
	for(const slot of slots){
		if(!slot.isReady||slot.song!==null||loadIndex>=queue.length){
			continue;
		}
		slot.song = queue[loadIndex];
		loadIndex++;
		slot.player.mute();
		slot.player.loadVideoById(slot.song.videoId);
	}
}

//tick slots function, gets every loading song paused at its random spot, ready to play the moment its turn comes
function tickSlots(){
	fillSlots();
	for(const slot of slots){
		if(slot.song===null||slot.isLoaded){
			continue;
		}
		slot.loadTime+=tickLength;
		//an advert before the song shows up as not playing, so this also waits out adverts
		if(slot.player.getPlayerState()!==YT.PlayerState.PLAYING){
			continue;
		}
		//the player can still be reporting the song it held before
		if(slot.player.getVideoData().video_id!==slot.song.videoId){
			continue;
		}
		//first time it is playing: the length is known now, so pick the spot and jump there
		if(slot.clipStart===noStart){
			const duration = slot.player.getDuration();
			if(duration>0){
				slot.clipStart = getClipStart(duration);
				slot.player.seekTo(slot.clipStart,true);
			}
			continue;
		}
		//playing again after the jump, so hold it there until its turn
		if(slot.player.getCurrentTime()>=slot.clipStart){
			slot.player.pauseVideo();
			slot.isLoaded = true;
			continue;
		}
		//the jump has not happened yet, so ask for it again every so often
		slot.seekTime+=tickLength;
		if(slot.seekTime>=seekRetrySeconds*second){
			slot.player.seekTo(slot.clipStart,true);
			slot.seekTime = 0;
		}
	}
}

//get clip start function, returns a random second the clip can start on and still fit
function getClipStart(duration){
	const latest = Math.max(0,duration-settings.clipSeconds);
	return Math.floor(Math.random()*latest);
}

//remove from library function
function removeFromLibrary(song){
	const index = songs.indexOf(song);
	if(index!==-1){
		songs.splice(index,1);
		saveSongs();
	}
}

//remove broken function, YouTube calls this when a video will not play (removed, private or embedding switched off)
function removeBroken(event){
	const slot = getSlot("player",event.target);
	if(slot===null||slot.song===null){
		return;
	}
	brokenSongs.push(slot.song);
	removeFromLibrary(slot.song);
	emptySlot(slot);
	show();
}

//remove chosen function, the Remove button, for a song that turns out not to suit the quiz
function removeChosen(){
	if(page!=="quiz"||phase==="cooldown"||phase==="loading"){
		return;
	}
	removedSongs.push(queue[songIndex]);
	removeFromLibrary(queue[songIndex]);
	isPaused = false;
	nextSong();
	show();
}

//skip song function
function skipSong(){
	skippedSongs.push(queue[songIndex]);
	nextSong();
	show();
}

//start cooldown function, the quiet gap before each song
function startCooldown(){
	phase = "cooldown";
	timeLeft = cooldownSeconds*second;
	show();
}

//next song function
function nextSong(){
	const slot = getSlot("song",queue[songIndex]);
	if(slot!==null){
		emptySlot(slot);
	}
	songIndex++;
	//songs YouTube has already refused while loading are passed over without a countdown
	while(songIndex<queue.length&&brokenSongs.includes(queue[songIndex])){
		songIndex++;
	}
	if(songIndex>=queue.length){
		songIndex = queue.length-1;
		stopQuiz();
		page = "over";
	}
	else{
		startCooldown();
	}
	show();
}

//swap in ready song function, moves a later song that is ready into this turn, returns true if it found one
function swapInReadySong(){
	const song = queue[songIndex];
	for(let i=songIndex+1;i<queue.length;i++){
		const slot = getSlot("song",queue[i]);
		if(slot===null||!slot.isLoaded){
			continue;
		}
		//with difficulty on, only a song of the same difficulty can take the turn, to keep easy first
		if(settings.considersDifficulty&&queue[i].difficulty!==song.difficulty){
			continue;
		}
		queue[songIndex] = queue[i];
		queue[i] = song;
		return true;
	}
	return false;
}

//play clip function, lets the sound through on a song that is ready
function playClip(slot){
	activeSlot = slot;
	player = slot.player;
	player.seekTo(slot.clipStart,true);
	player.unMute();
	player.playVideo();
	phase = "clip";
	timeLeft = settings.clipSeconds*second;
	show();
}

//reveal answer function
function revealAnswer(){
	phase = "answer";
	timeLeft = settings.answerSeconds*second;
	if(settings.keepsPlaying){
		player.playVideo();
	}
	else{
		player.pauseVideo();
	}
	show();
}

//next step function, the Next button skips whatever is happening now
function nextStep(){
	isPaused = false;
	if(phase==="answer"){
		nextSong();
	}
	else if(phase==="clip"||phase==="guess"){
		revealAnswer();
	}
	show();
}

//replay clip function
function replayClip(){
	if(phase!=="guess"){
		return;
	}
	isPaused = false;
	player.seekTo(activeSlot.clipStart,true);
	player.playVideo();
	phase = "clip";
	timeLeft = settings.clipSeconds*second;
	show();
}

//pause quiz function, pauses and resumes
function pauseQuiz(){
	isPaused = !isPaused;
	const isSounding = phase==="clip"||(phase==="answer"&&settings.keepsPlaying);
	if(isSounding&&isPaused){
		player.pauseVideo();
	}
	if(isSounding&&!isPaused){
		player.playVideo();
	}
	show();
}

//tick function, runs every tickLength and moves the quiz along
function tick(){
	tickSlots(); // songs keep loading even while the quiz is paused
	if(isPaused){
		return;
	}
	switch(phase){
		case "cooldown":
			tickCooldown();
			break;
		case "loading":
			tickLoading();
			break;
		case "clip":
			tickClip();
			break;
		case "guess":
			tickGuess();
			break;
		case "answer":
			tickAnswer();
			break;
	}
	show();
}

//tick cooldown function
function tickCooldown(){
	timeLeft-=tickLength;
	if(timeLeft<=0){
		phase = "loading";
		tickLoading();
	}
}

//tick loading function, plays the song whose turn it is if it is ready, and decides what to do if it is not
function tickLoading(){
	const song = queue[songIndex];
	if(brokenSongs.includes(song)){
		nextSong();
		return;
	}
	const slot = getSlot("song",song);
	//no slot yet means the players are still being built
	if(slot===null){
		return;
	}
	if(slot.isLoaded){
		playClip(slot);
		return;
	}
	//not ready: a later song that is ready takes this turn, and this one gets longer to load
	if(swapInReadySong()){
		playClip(getSlot("song",queue[songIndex]));
		return;
	}
	//nothing else is ready either, so it is skipped once it has had its loading time
	if(slot.loadTime>=loadMaxSeconds*second){
		skipSong();
	}
}

//tick clip function
function tickClip(){
	timeLeft-=tickLength;
	if(timeLeft<=0){
		player.pauseVideo();
		phase = "guess";
		timeLeft = settings.guessSeconds*second;
	}
}

//tick guess function
function tickGuess(){
	timeLeft-=tickLength;
	if(timeLeft<=0){
		revealAnswer();
	}
}

//tick answer function
function tickAnswer(){
	if(!settings.isHandsFree){
		return;
	}
	timeLeft-=tickLength;
	if(timeLeft<=0){
		nextSong();
	}
}

//YouTube's own script looks for a function with exactly this name and calls it once it has loaded
function onYouTubeIframeAPIReady(){
	isApiReady = true;
}

//event listeners
for(const button of buttons){
	document.querySelector(`#${button.tag}`).addEventListener("click",button.func);
}

fillPicker(difficultyInput);
fillSettings();
readSettings();
loadSongs();
show();
