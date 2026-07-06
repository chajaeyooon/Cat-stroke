/* ----------------------------------------------------
   냥이 쓰담쓰담 - app.js
   기능: 고양이 상태 관리, 인터랙티브 툴, Web Audio API 사운드 신스, 로컬스토리지 저장
------------------------------------------------------- */

// --- 게임 상태 객체 ---
let state = {
    name: '치즈냥',
    level: 1,
    xp: 0,
    affection: 0,
    hunger: 100, // 0~100 (100: 배부름, 0: 굶주림)
    energy: 100, // 0~100 (100: 활발함, 0: 졸림)
    totalPets: 0,
    isSleeping: false,
    selectedTool: 'pet' // pet, brush, laser, feed, tower
};

// --- DOM 엘리먼트 참조 ---
const welcomeOverlay = document.getElementById('welcome-overlay');
const startBtn = document.getElementById('start-btn');
const catContainer = document.getElementById('cat-container');
const catImg = document.getElementById('cat-img');
const catImageWrapper = document.getElementById('cat-image-wrapper');
const particleContainer = document.getElementById('particle-container');
const speechBubble = document.getElementById('speech-bubble');
const laserPointer = document.getElementById('laser-pointer');

// 고양이 이름 UI
const catNameDisplay = document.getElementById('cat-name-display');
const catNameInput = document.getElementById('cat-name-input');
const editNameBtn = document.getElementById('edit-name-btn');
const catNameBadge = document.getElementById('cat-name-badge');

// 스탯 UI
const levelBadge = document.getElementById('level-badge');
const levelTitle = document.getElementById('level-title');
const xpText = document.getElementById('xp-text');
const xpBar = document.getElementById('xp-bar');
const statAffection = document.getElementById('stat-affection');
const statHungerPct = document.getElementById('stat-hunger-pct');
const hungerBar = document.getElementById('hunger-bar');
const statEnergyPct = document.getElementById('stat-energy-pct');
const energyBar = document.getElementById('energy-bar');
const totalPetsText = document.getElementById('total-pets');
const catMoodText = document.getElementById('cat-mood-text');

// 툴바 버튼
const toolBtns = document.querySelectorAll('.tool-btn');
const sleepBtn = document.getElementById('sleep-btn');
const sleepBtnText = document.getElementById('sleep-btn-text');

// 모달 & 상점
const shopToggleBtn = document.getElementById('shop-toggle-btn');
const shopModal = document.getElementById('shop-modal');
const shopCloseBtn = document.getElementById('shop-close-btn');
const shopPointsText = document.getElementById('shop-points');
const resetBtn = document.getElementById('reset-btn');

// 상점 개별 버튼
const btnBuyCatnip = document.getElementById('btn-buy-catnip');

// --- Web Audio API 오디오 엔진 ---
let audioCtx = null;
let purrOsc1 = null, purrOsc2 = null, purrLfo = null, purrGain = null, purrFilter = null;
let isPurring = false;
let ambientMeowTimer = null;

// 오디오 초기화
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

// 1. 골골송 (Purr) 신디사이저 - 부드럽고 따뜻한 90Hz 비트와 20Hz LFO 트레몰로
function startPurrSound() {
    if (isPurring || !audioCtx || state.isSleeping) return;
    isPurring = true;

    try {
        purrFilter = audioCtx.createBiquadFilter();
        purrFilter.type = 'lowpass';
        purrFilter.frequency.setValueAtTime(140, audioCtx.currentTime);

        purrGain = audioCtx.createGain();
        purrGain.gain.setValueAtTime(0, audioCtx.currentTime);
        purrGain.gain.linearRampToValueAtTime(0.35, audioCtx.currentTime + 0.15); // 자연스러운 페이드인

        // 약간의 디튜닝(Detune)을 적용해 부드러운 맥놀이음(Beating) 구현
        purrOsc1 = audioCtx.createOscillator();
        purrOsc1.type = 'triangle';
        purrOsc1.frequency.setValueAtTime(85, audioCtx.currentTime);

        purrOsc2 = audioCtx.createOscillator();
        purrOsc2.type = 'triangle';
        purrOsc2.frequency.setValueAtTime(87, audioCtx.currentTime);

        // 골골송 특유의 잘게 떨리는 볼륨 조절을 위한 LFO (24Hz)
        purrLfo = audioCtx.createOscillator();
        purrLfo.type = 'sine';
        purrLfo.frequency.setValueAtTime(24, audioCtx.currentTime);

        let lfoGain = audioCtx.createGain();
        lfoGain.gain.setValueAtTime(0.18, audioCtx.currentTime);

        let ampGain = audioCtx.createGain();
        ampGain.gain.setValueAtTime(0.18, audioCtx.currentTime);

        // LFO 연결 구조
        purrLfo.connect(lfoGain);
        lfoGain.connect(ampGain.gain);

        purrOsc1.connect(ampGain);
        purrOsc2.connect(ampGain);

        ampGain.connect(purrFilter);
        purrFilter.connect(purrGain);
        purrGain.connect(audioCtx.destination);

        purrOsc1.start();
        purrOsc2.start();
        purrLfo.start();
    } catch (e) {
        console.error("골골송 오디오 합성 오류:", e);
    }
}

function stopPurrSound() {
    if (!isPurring) return;
    isPurring = false;

    let cg = purrGain;
    let o1 = purrOsc1;
    let o2 = purrOsc2;
    let l = purrLfo;

    if (cg && audioCtx) {
        try {
            cg.gain.cancelScheduledValues(audioCtx.currentTime);
            cg.gain.setValueAtTime(cg.gain.value, audioCtx.currentTime);
            cg.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25); // 페이드아웃
            
            setTimeout(() => {
                try {
                    o1.stop();
                    o2.stop();
                    l.stop();
                } catch (e) {}
            }, 300);
        } catch (e) {}
    }

    purrOsc1 = null;
    purrOsc2 = null;
    purrLfo = null;
    purrGain = null;
    purrFilter = null;
}

// 2. 야옹소리 (Meow) 신디사이저 - 피치 스윕과 대역 통과 필터 조합
function playMeowSound(pitch = 1.0) {
    if (!audioCtx || state.isSleeping) return;

    try {
        let osc = audioCtx.createOscillator();
        let oscGain = audioCtx.createGain();
        let filter = audioCtx.createBiquadFilter();
        let now = audioCtx.currentTime;

        osc.type = 'triangle';
        // '미-에-아-옹' 형태의 주파수 변화
        osc.frequency.setValueAtTime(390 * pitch, now);
        osc.frequency.exponentialRampToValueAtTime(620 * pitch, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(330 * pitch, now + 0.45);

        // 고양이 목소리의 비음 필터링
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950, now);
        filter.frequency.exponentialRampToValueAtTime(650, now + 0.45);
        filter.Q.setValueAtTime(1.8, now);

        oscGain.gain.setValueAtTime(0, now);
        oscGain.gain.linearRampToValueAtTime(0.12, now + 0.04);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        osc.connect(filter);
        filter.connect(oscGain);
        oscGain.connect(audioCtx.destination);

        osc.start(now);
        osc.stop(now + 0.5);
    } catch (e) {
        console.error("야옹 오디오 합성 오류:", e);
    }
}

// 3. 브러싱 마찰음 (Brush) - 화이트 노이즈 밴드패스 필터 스윕
function playBrushSound() {
    if (!audioCtx) return;

    try {
        let bufferSize = audioCtx.sampleRate * 0.16; // 0.16초
        let buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        let data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        let noiseSource = audioCtx.createBufferSource();
        noiseSource.buffer = buffer;

        let filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1300, audioCtx.currentTime);
        filter.Q.setValueAtTime(1.2, audioCtx.currentTime);

        let gainNode = audioCtx.createGain();
        gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.16);

        noiseSource.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        noiseSource.start();
    } catch (e) {}
}

// 4. 먹이 섭취음 (Eat) - 냠냠 거리는 작은 펄스음 3회 연속
function playEatSound() {
    if (!audioCtx) return;

    try {
        let now = audioCtx.currentTime;
        for (let i = 0; i < 3; i++) {
            let time = now + i * 0.14;
            let osc = audioCtx.createOscillator();
            let gainNode = audioCtx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(180, time);
            osc.frequency.exponentialRampToValueAtTime(60, time + 0.08);

            gainNode.gain.setValueAtTime(0.06, time);
            gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.08);

            osc.connect(gainNode);
            gainNode.connect(audioCtx.destination);

            osc.start(time);
            osc.stop(time + 0.1);
        }
    } catch (e) {}
}

// 5. 캣타워 점프/등반음 (Climb) - 피치가 급격히 상승하는 짧은 사인파
function playClimbSound() {
    if (!audioCtx) return;
    try {
        let now = audioCtx.currentTime;
        let osc = audioCtx.createOscillator();
        let gainNode = audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.15); // 위로 뛰는 느낌의 주파수 변화

        gainNode.gain.setValueAtTime(0.08, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        osc.start(now);
        osc.stop(now + 0.16);
    } catch (e) {}
}

// --- 레벨 타이틀 딕셔너리 ---
const LEVEL_TITLES = {
    1: '초보 집사',
    2: '견습 집사',
    3: '능숙한 집사',
    4: '고양이 애호가',
    5: '프로 골골러',
    6: '냥이 단짝',
    7: '고양이 소통 전문가',
    8: '캣 마스터',
    9: '천생 고양이 동반자',
    10: '고양이의 신'
};

function getLevelTitle(level) {
    return LEVEL_TITLES[level] || `전설의 집사 (Lv.${level})`;
}

// --- UI 업데이트 함수 ---
function updateUi() {
    // 고양이 이름 표시
    if (catNameDisplay) {
        catNameDisplay.textContent = state.name || '치즈냥';
    }

    // 친밀도 및 포인트
    statAffection.textContent = state.affection;
    shopPointsText.textContent = state.affection;
    totalPetsText.textContent = state.totalPets;

    // 레벨 및 경험치
    levelBadge.textContent = `Lv.${state.level}`;
    levelTitle.textContent = getLevelTitle(state.level);
    
    let xpNeeded = state.level * 100;
    xpText.textContent = `${state.xp} / ${xpNeeded}`;
    xpBar.style.width = `${(state.xp / xpNeeded) * 100}%`;

    // 배고픔 및 포만감
    statHungerPct.textContent = `${Math.round(state.hunger)}%`;
    hungerBar.style.width = `${state.hunger}%`;
    if (state.hunger < 30) {
        hungerBar.style.background = 'linear-gradient(90deg, #ff4d4d, #ff7675)';
    } else {
        hungerBar.style.background = 'linear-gradient(90deg, #ffa502, #ff7f50)';
    }

    // 피로도 및 에너지
    statEnergyPct.textContent = `${Math.round(state.energy)}%`;
    energyBar.style.width = `${state.energy}%`;
    if (state.energy < 25) {
        energyBar.style.background = 'linear-gradient(90deg, #ff4d4d, #ff7675)';
    } else {
        energyBar.style.background = 'linear-gradient(90deg, #2ed573, #7bed9f)';
    }

    // 기분 상태 계산 및 이미지 전환
    let mood = '행복함';
    let catImgFile = '/assets/cat_idle.png';
    
    if (state.isSleeping) {
        mood = '곤히 잠듦';
        catImgFile = '/assets/cat_sleepy.png';
        catImg.className = 'cat-img sleeping';
    } else {
        catImg.className = 'cat-img breathing';
        
        if (state.hunger < 25) {
            mood = '배고프고 슬픔 😢';
        } else if (state.energy < 20) {
            mood = '졸려요... 🥱';
        } else if (state.affection > 0 && isPurring) {
            mood = '골골송 부르는 중 🥰';
            catImgFile = '/assets/cat_happy.png';
        }
    }
    
    catMoodText.textContent = mood;
    
    // 현재 표시 중인 이미지와 다를 때만 교체 (화면 깜빡임 방지)
    const currentImgName = catImg.src.substring(catImg.src.lastIndexOf('/') + 1);
    const targetImgName = catImgFile.substring(catImgFile.lastIndexOf('/') + 1);
    if (currentImgName !== targetImgName) {
        catImg.src = catImgFile;
    }

    // 잠자기 버튼 상태
    if (state.isSleeping) {
        sleepBtn.classList.add('active');
        sleepBtnText.textContent = '고양이 깨우기';
    } else {
        sleepBtn.classList.remove('active');
        sleepBtnText.textContent = '낮잠 재우기';
    }
}

// --- 경험치 추가 및 레벨업 시스템 ---
function addXp(amount) {
    if (state.isSleeping) return; // 잠자는 동안은 경험치 획득 안 됨
    
    state.xp += amount;
    let xpNeeded = state.level * 100;
    
    if (state.xp >= xpNeeded) {
        state.xp -= xpNeeded;
        state.level++;
        triggerLevelUpEffects();
    }
    
    updateUi();
    saveToLocalStorage();
}

// 레벨업 축하 연출
function triggerLevelUpEffects() {
    playMeowSound(1.3);
    setTimeout(() => playMeowSound(1.5), 180);
    
    showSpeechBubble(`🎉 레벨 업! Lv.${state.level} 집사가 되었습니다!`);
    
    // 축하용 오색 파티클 마구 분사
    for (let i = 0; i < 30; i++) {
        setTimeout(() => {
            const x = Math.random() * catContainer.clientWidth;
            const y = Math.random() * catContainer.clientHeight;
            const colors = ['🌸', '⭐', '✨', '🌈', '🎊', '🎀'];
            const emoji = colors[Math.floor(Math.random() * colors.length)];
            createCustomParticle(x, y, emoji);
        }, i * 40);
    }
}

// --- 데이터 저장 및 복구 ---
function saveToLocalStorage() {
    localStorage.setItem('catPettingState_v1', JSON.stringify(state));
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem('catPettingState_v1');
    if (saved) {
        try {
            const loadedState = JSON.parse(saved);
            // 호환성을 위해 안전하게 덮어쓰기
            state = { ...state, ...loadedState };
            
            // Set, Map과 다르게 단순 객체이므로 안전하게 할당됨
            updateUi();
        } catch (e) {
            console.error("데이터 로드 오류:", e);
        }
    }
}

// --- 말풍선 메시지 연출 ---
let speechTimer = null;
function showSpeechBubble(text, duration = 3000) {
    speechBubble.textContent = text;
    speechBubble.classList.remove('hidden');
    
    // 가운뎃정렬 보정
    speechBubble.style.left = '50%';
    speechBubble.style.transform = 'translate(-50%, -100%)';
    
    if (speechTimer) clearTimeout(speechTimer);
    speechTimer = setTimeout(() => {
        speechBubble.classList.add('hidden');
    }, duration);
}

// --- 파티클 시스템 ---
function createCustomParticle(x, y, emoji = '❤️') {
    const p = document.createElement('div');
    p.className = 'particle';
    p.textContent = emoji;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    
    // 무작위 약간의 오프셋 각도
    const randomRot = (Math.random() * 40 - 20) + 'deg';
    p.style.setProperty('--rot', randomRot);
    
    particleContainer.appendChild(p);
    
    // 애니메이션 1초 후 자동 소멸
    setTimeout(() => {
        p.remove();
    }, 1000);
}

// --- 고양이 상호작용 관련 마우스 트래킹 ---
let isDragging = false;
let lastX = 0;
let lastY = 0;
let cumulativeDragDist = 0;

catContainer.addEventListener('mousedown', (e) => {
    if (state.isSleeping) {
        showSpeechBubble("드르렁... 💤 고양이가 깊은 단잠에 빠져 있어요.");
        playMeowSound(0.6); // 낮고 졸린 소리
        return;
    }
    
    isDragging = true;
    initAudio();
    
    const rect = catContainer.getBoundingClientRect();
    lastX = e.clientX - rect.left;
    lastY = e.clientY - rect.top;
    cumulativeDragDist = 0;
    
    handleInteractionStart(lastX, lastY);
});

catContainer.addEventListener('mousemove', (e) => {
    if (!isDragging || state.isSleeping) {
        // 레이저 모드인 경우 마우스 포인터만 따라다님
        if (state.selectedTool === 'laser' && !state.isSleeping) {
            updateLaserPointer(e);
        }
        return;
    }
    
    const rect = catContainer.getBoundingClientRect();
    const curX = e.clientX - rect.left;
    const curY = e.clientY - rect.top;
    
    // 마우스 이동 거리 산출
    const dist = Math.hypot(curX - lastX, curY - lastY);
    cumulativeDragDist += dist;
    
    // 매 15px 드래그마다 파티클 생성 및 이펙트 반응
    if (cumulativeDragDist > 15) {
        handleInteractionMove(curX, curY);
        cumulativeDragDist = 0;
    }
    
    lastX = curX;
    lastY = curY;
    
    if (state.selectedTool === 'laser') {
        updateLaserPointer(e);
    }
});

window.addEventListener('mouseup', () => {
    if (isDragging) {
        isDragging = false;
        handleInteractionEnd();
    }
});

catContainer.addEventListener('mouseleave', () => {
    if (isDragging) {
        isDragging = false;
        handleInteractionEnd();
    }
});

// -- 모바일 터치 이벤트 --
catContainer.addEventListener('touchstart', (e) => {
    if (state.isSleeping) {
        showSpeechBubble("드르렁... 💤 고양이가 곤히 자고 있어요.");
        return;
    }
    
    isDragging = true;
    initAudio();
    
    const rect = catContainer.getBoundingClientRect();
    const touch = e.touches[0];
    lastX = touch.clientX - rect.left;
    lastY = touch.clientY - rect.top;
    cumulativeDragDist = 0;
    
    handleInteractionStart(lastX, lastY);
}, { passive: true });

catContainer.addEventListener('touchmove', (e) => {
    if (!isDragging || state.isSleeping) return;
    
    const rect = catContainer.getBoundingClientRect();
    const touch = e.touches[0];
    const curX = touch.clientX - rect.left;
    const curY = touch.clientY - rect.top;
    
    const dist = Math.hypot(curX - lastX, curY - lastY);
    cumulativeDragDist += dist;
    
    if (cumulativeDragDist > 15) {
        handleInteractionMove(curX, curY);
        cumulativeDragDist = 0;
    }
    
    lastX = curX;
    lastY = curY;
}, { passive: true });

catContainer.addEventListener('touchend', () => {
    if (isDragging) {
        isDragging = false;
        handleInteractionEnd();
    }
});

// --- 도구별 마우스 상호작용 정밀 정의 ---
function handleInteractionStart(x, y) {
    if (state.selectedTool === 'pet') {
        startPurrSound();
        triggerPetAction(x, y);
    } else if (state.selectedTool === 'brush') {
        triggerBrushAction(x, y);
    } else if (state.selectedTool === 'laser') {
        triggerLaserAction(x, y);
    } else if (state.selectedTool === 'feed') {
        triggerFeedAction(x, y);
    } else if (state.selectedTool === 'tower') {
        catImg.className = 'cat-img climbing';
        triggerTowerAction(x, y);
    }
}

function handleInteractionMove(x, y) {
    if (state.selectedTool === 'pet') {
        triggerPetAction(x, y);
    } else if (state.selectedTool === 'brush') {
        triggerBrushAction(x, y);
    } else if (state.selectedTool === 'laser') {
        triggerLaserAction(x, y);
    } else if (state.selectedTool === 'tower') {
        triggerTowerAction(x, y);
    }
}

function handleInteractionEnd() {
    stopPurrSound();
    
    // 쓰다듬는 게 끝나면 행복한 표정이 1.5초 후 점차 가라앉음
    if (state.selectedTool === 'pet') {
        setTimeout(() => {
            updateUi();
        }, 1500);
    } else if (state.selectedTool === 'tower') {
        catImg.className = 'cat-img breathing';
        updateUi();
    }
}

// 1. 쓰다듬기(Pet) 처리
function triggerPetAction(x, y) {
    state.totalPets++;
    state.affection += 1;
    
    // 기력 소모(적음)
    state.energy = Math.max(0, state.energy - 0.05);
    
    // 경험치 획득
    addXp(1);
    
    // 하트 파티클
    createCustomParticle(x, y, '❤️');
    
    // 가끔 윙크하거나 행복해하는 표정 렌더
    if (Math.random() < 0.15) {
        catImg.src = '/assets/cat_happy.png';
        if (Math.random() < 0.2) {
            playMeowSound(1.1);
            showSpeechBubble(Math.random() < 0.5 ? "골골골..." : "냐아앙~ 기분 좋다냥");
        }
    }
    
    updateUi();
}

// 2. 빗질하기(Brush) 처리
function triggerBrushAction(x, y) {
    state.affection += 2;
    state.energy = Math.max(0, state.energy - 0.08); // 약간 기력 소모
    addXp(2);
    
    // 반짝이 파티클
    createCustomParticle(x, y, '✨');
    playBrushSound();
    
    if (Math.random() < 0.08) {
        catImg.src = '/assets/cat_happy.png';
        showSpeechBubble("시원하다냥! 🍀");
    }
    
    updateUi();
}

// 3. 레이저 포인터 처리
function updateLaserPointer(e) {
    const rect = catContainer.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    laserPointer.style.opacity = '1';
    laserPointer.style.left = `${x}px`;
    laserPointer.style.top = `${y}px`;
    
    // 고양이의 시선 추적 모션 (CSS Transform 응용)
    // 고양이의 중심점 구하기
    const catCenterX = catContainer.clientWidth / 2;
    const catCenterY = catContainer.clientHeight / 2;
    
    // 레이저 점까지의 각도 및 거리
    const dx = x - catCenterX;
    const dy = y - catCenterY;
    
    // 고양이 이미지에 자연스러운 회전과 기울기 한계치 부여 (-15~15px, -8~8deg)
    const moveX = Math.min(Math.max(dx * 0.08, -20), 20);
    const moveY = Math.min(Math.max(dy * 0.08, -15), 15);
    const rotZ = Math.min(Math.max(dx * 0.03, -8), 8);
    
    catImageWrapper.style.transform = `translate(${moveX}px, ${moveY}px) rotate(${rotZ}deg)`;
}

function triggerLaserAction(x, y) {
    // 레이저 포커스는 활발히 놀아주므로 애정이 크게 오르고 기력이 대폭 감소
    state.affection += 3;
    state.energy = Math.max(0, state.energy - 0.7); // 레이저 놀이는 기력 소모가 매우 큼
    addXp(4);
    
    createCustomParticle(x, y, '🔴');
    
    if (Math.random() < 0.15) {
        showSpeechBubble(Math.random() < 0.5 ? "저 빨간 점 잡을꼬양!" : "슉슉! 날쌔다냥");
        playMeowSound(1.2); // 흥분한 톤
    }
    
    updateUi();
}

// 4. 먹이 주기(Feed) 처리
function triggerFeedAction(x, y) {
    if (state.hunger >= 95) {
        showSpeechBubble("고양이가 너무 배불러서 먹기 싫대요! 🐟");
        return;
    }
    
    isDragging = false; // 먹이 투척은 드래그하지 않음
    
    // 클릭 위치에 물고기 생성
    const fish = document.createElement('div');
    fish.className = 'particle';
    fish.textContent = '🐟';
    fish.style.left = `${x}px`;
    fish.style.top = `${y}px`;
    fish.style.fontSize = '32px';
    fish.style.transition = 'all 0.6s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
    particleContainer.appendChild(fish);
    
    // 0.1초 후 고양이 입 근처로 떨어지는 애니메이션 적용
    setTimeout(() => {
        fish.style.left = '50%';
        fish.style.top = '65%';
        fish.style.opacity = '0';
        fish.style.transform = 'translate(-50%, -50%) scale(0.5)';
    }, 50);
    
    // 음식 냠냠
    setTimeout(() => {
        fish.remove();
        playEatSound();
        
        state.hunger = Math.min(100, state.hunger + 25);
        state.affection += 5;
        addXp(8);
        
        // 먹고 나면 확실한 해피 표정 렌더 및 1.5초 유지
        catImg.src = '/assets/cat_happy.png';
        showSpeechBubble("냠냠, 꿀맛이다냥! 🐟❤️");
        
        updateUi();
        
        setTimeout(() => {
            updateUi();
        }, 1500);
        
    }, 600);
}

// 5. 캣타워 타기(Tower) 처리
function triggerTowerAction(x, y) {
    state.affection += 1.5;
    state.energy = Math.max(0, state.energy - 0.12); // 중간 정도의 기력 소모
    addXp(3);

    createCustomParticle(x, y, Math.random() < 0.5 ? '🏰' : '🐾');
    playClimbSound();

    if (Math.random() < 0.08) {
        catImg.src = '/assets/cat_happy.png';
        showSpeechBubble(Math.random() < 0.5 ? "영차영차! 높은 곳이 좋다냥" : "캣타워 정복완료! 🐾");
    }

    updateUi();
}

// 레이저 포인터 화면 해제
function deactivateLaserEffect() {
    laserPointer.style.opacity = '0';
    catImageWrapper.style.transform = 'translate(0, 0) rotate(0deg)';
}

// --- 툴바 버튼 핸들러 연동 ---
toolBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        if (state.isSleeping) {
            showSpeechBubble("고양이가 자고 있을 땐 도구를 사용할 수 없어요. 깨워주세요! 💤");
            return;
        }
        
        toolBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const tool = btn.getAttribute('data-tool');
        state.selectedTool = tool;
        
        // CSS 바디 클래스 업데이트 (커서 핸들링용)
        document.body.className = `tool-${tool}`;
        
        // 레이저 모드 해제 관리
        if (tool !== 'laser') {
            deactivateLaserEffect();
        }
    });
});

// 낮잠 재우기 토글
sleepBtn.addEventListener('click', () => {
    initAudio();
    state.isSleeping = !state.isSleeping;
    
    if (state.isSleeping) {
        deactivateLaserEffect();
        stopPurrSound();
        showSpeechBubble("고양이가 잠에 듭니다. 잘 자렴... 💤");
        playMeowSound(0.7);
    } else {
        showSpeechBubble("고양이가 기지개를 켜며 일어납니다! 🐾");
        playMeowSound(1.0);
    }
    
    updateUi();
    saveToLocalStorage();
});

// --- 자연 감쇠 타이머 (5초마다 실행) ---
setInterval(() => {
    if (state.isSleeping) {
        // 잘 자고 있을 땐 에너지 회복, 허기는 조금씩만 감소
        state.energy = Math.min(100, state.energy + 8);
        state.hunger = Math.max(0, state.hunger - 0.2);
        
        // 다 회복되면 깨우기
        if (state.energy >= 100) {
            state.isSleeping = false;
            showSpeechBubble("잠을 푹 자고 개운하게 일어났어요! ☀️");
            playMeowSound(1.05);
        }
    } else {
        // 깨어 있을 땐 자연 기력 감쇠 및 허기 지속
        state.energy = Math.max(0, state.energy - 0.6);
        state.hunger = Math.max(0, state.hunger - 1.2);
        
        // 허기/기력이 너무 바닥나면 강제로 알림 
        if (state.hunger === 0 && Math.random() < 0.1) {
            showSpeechBubble("배고파서 기운이 없어요... 츄르를 달라옹 🐟");
            playMeowSound(0.8);
        }
        
        // 에너지가 0이 되면 강제 수면 유도
        if (state.energy === 0) {
            state.isSleeping = true;
            showSpeechBubble("너무 졸린 나머지 고양이가 스르륵 졸기 시작합니다. 💤");
            playMeowSound(0.7);
        }
    }
    updateUi();
    saveToLocalStorage();
}, 5000);

// --- 랜덤 자연 Meow 사운드 (40~60초 주기) ---
function scheduleAmbientMeow() {
    const delay = (Math.random() * 20 + 40) * 1000;
    ambientMeowTimer = setTimeout(() => {
        if (!state.isSleeping && Math.random() < 0.6) {
            playMeowSound(0.95 + Math.random() * 0.15);
            showSpeechBubble("냐아옹~ 🐾");
        }
        scheduleAmbientMeow();
    }, delay);
}

// --- 코스튬 상점 & 모달 제어 ---
shopToggleBtn.addEventListener('click', () => {
    initAudio();
    shopPointsText.textContent = state.affection;
    shopModal.classList.remove('hidden');
});

shopCloseBtn.addEventListener('click', () => {
    shopModal.classList.add('hidden');
});

// 모달 외부 클릭 시 닫기
shopModal.addEventListener('click', (e) => {
    if (e.target === shopModal) {
        shopModal.classList.add('hidden');
    }
});

// 캣닢 구매 (1회성 즉시 회복 소비 아이템)
btnBuyCatnip.addEventListener('click', () => {
    const price = 10;
    if (state.affection < price) {
        showSpeechBubble("포인트가 부족해 캣닢을 살 수 없습니다! 💔");
        return;
    }
    if (state.isSleeping) {
        showSpeechBubble("자고 있는 고양이에게 캣닢을 줄 수 없습니다.");
        return;
    }
    
    state.affection -= price;
    state.energy = Math.min(100, state.energy + 30);
    state.hunger = Math.min(100, state.hunger + 15);
    addXp(12);
    
    // 파티클
    for (let i = 0; i < 8; i++) {
        setTimeout(() => {
            const rx = catContainer.clientWidth / 2 + (Math.random() * 120 - 60);
            const ry = catContainer.clientHeight / 2 + (Math.random() * 120 - 60);
            createCustomParticle(rx, ry, '🌿');
        }, i * 100);
    }
    
    catImg.src = '/assets/cat_happy.png';
    showSpeechBubble("캣닢 효과 폭발! 냥이가 뒹굴며 무아지경에 빠졌습니다! 🌿🤪");
    playMeowSound(1.4); // 높은 Meow
    
    updateUi();
    saveToLocalStorage();
    
    setTimeout(() => {
        updateUi();
    }, 2000);
});

// 리셋 기능
resetBtn.addEventListener('click', () => {
    if (confirm("정말로 고양이 육성 데이터를 전체 초기화하시겠습니까?")) {
        localStorage.removeItem('catPettingState_v1');
        state = {
            name: '치즈냥',
            level: 1,
            xp: 0,
            affection: 0,
            hunger: 100,
            energy: 100,
            totalPets: 0,
            isSleeping: false,
            selectedTool: 'pet'
        };
        deactivateLaserEffect();
        stopPurrSound();
        updateUi();
        showSpeechBubble("데이터가 완전히 초기화되었습니다. 처음부터 다시 시작해요!");
    }
});

// --- 고양이 이름 변경 기능 ---
let isEditingName = false;

editNameBtn.addEventListener('click', (e) => {
    e.stopPropagation(); // 드래그 이벤트 트리거 차단
    
    if (state.isSleeping) {
        showSpeechBubble("고양이가 잠자는 동안에는 이름을 바꿀 수 없어요. Zzz");
        return;
    }
    
    if (isEditingName) {
        saveName();
        return;
    }
    
    isEditingName = true;
    catNameInput.value = state.name || '치즈냥';
    
    // UI 전환
    catNameDisplay.classList.add('hidden');
    catNameInput.classList.remove('hidden');
    editNameBtn.textContent = '💾';
    
    catNameInput.focus();
    catNameInput.select();
});

function saveName() {
    if (!isEditingName) return;
    isEditingName = false;
    
    let newName = catNameInput.value.trim();
    if (!newName) {
        newName = '치즈냥';
    }
    
    state.name = newName;
    
    // UI 복구
    catNameDisplay.classList.remove('hidden');
    catNameInput.classList.add('hidden');
    editNameBtn.textContent = '✏️';
    
    showSpeechBubble(`이름이 '${newName}'(으)로 변경되었다냥! 🐾`);
    playMeowSound(1.1);
    
    updateUi();
    saveToLocalStorage();
}

catNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        saveName();
    }
});

catNameInput.addEventListener('blur', saveName);

// --- 스타트 버튼 누를 때 시작 ---
startBtn.addEventListener('click', () => {
    initAudio();
    welcomeOverlay.classList.add('hidden');
    
    // 초기 로드 후 meow 사운드 재생으로 환영
    setTimeout(() => {
        playMeowSound(1.0);
        showSpeechBubble("반갑다냥! 쓰다듬어 달라냥 🐾");
    }, 500);
    
    // 환경 야옹 스케줄 기동
    scheduleAmbientMeow();
});

// --- 초기 진입점 ---
window.addEventListener('DOMContentLoaded', () => {
    loadFromLocalStorage();
    updateUi();
});
