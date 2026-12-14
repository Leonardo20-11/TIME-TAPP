function formatTimeTapUsername(name) {
    return String(name || "").replace(/[_#\/]+/g, " ").replace(/\s+/g, " ").trim();
}

function initTimeTapGame() {
    const SUPABASE_URL ="https://jnhkktvtxbsfbrafsnig.supabase.co";
    const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpuaGtrdHZ0eGJzZmJyYWZzbmlnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0NTMzNjAsImV4cCI6MjExMTAyOTM2MH0.xRde38jj8K1cBpbXIIDyc14OMSsjRVUMkqTEvwDq2Tw";

let cgSdkReady = false;
    let cgGameplayActive = false;
    let cgSdkGameplayActive = false;
    let cgGamesPlayedCounter = 0;
    let cgAudioMutedByAd = false;
    let cgAudioMutedBySdk = false;
    let cgAudioMutedByFocus = false;
    let cgAudioPausedByGame = false;
    let cgHappyTimePending = false;
    let cgSdkFailureReported = false;

    function cgGetSdkGame() {
        return window.CrazyGames && window.CrazyGames.SDK && window.CrazyGames.SDK.game
            ? window.CrazyGames.SDK.game
            : null;
    }
    function cgHandleSdkFailure(error) {
        cgSdkReady = false;
        cgSdkGameplayActive = false;
        if (cgSdkFailureReported) return;
        cgSdkFailureReported = true;
        console.warn("CrazyGames SDK is unavailable; continuing without platform services.", error);
        try {
            const g = cgGetSdkGame();
            if (g && typeof g.loadingStop === "function") g.loadingStop();
        } catch (e) {}
    }
    function cgSyncGameplayState() {
        if (!cgSdkReady || cgSdkGameplayActive === cgGameplayActive) return;
        try {
            const sdkGame = cgGetSdkGame();
            if (!sdkGame) return;
            const result = cgGameplayActive ? sdkGame.gameplayStart() : sdkGame.gameplayStop();
            cgSdkGameplayActive = cgGameplayActive;
            if (result && typeof result.catch === "function") {
                result.catch(cgHandleSdkFailure);
            }
        } catch (error) {
            cgHandleSdkFailure(error);
        }
    }

    function cgApplyAudioPolicy() {
        const shouldMute = cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || document.hidden;
        if (shouldMute) {
            stopHomeSymphony();
            if (audioCtx && audioCtx.state === "running") audioCtx.suspend().catch(() => {});
            if ("speechSynthesis" in window) window.speechSynthesis.cancel();
            return;
        }
        if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
        if (musicEnabled && menu && menu.style.display !== "none") startHomeSymphony();
    }

    function cgApplySdkSettings(settings) {
        if (!settings || typeof settings.muteAudio !== "boolean") return;
        cgAudioMutedBySdk = settings.muteAudio;
        cgApplyAudioPolicy();
    }

    async function initCrazyGamesSDK() {
        try {
            if (window.CrazyGames && window.CrazyGames.SDK) {
                const preSdkGame = cgGetSdkGame();
                if (preSdkGame && typeof preSdkGame.loadingStart === "function") {
                    try { preSdkGame.loadingStart(); } catch (e) {}
                }
                await window.CrazyGames.SDK.init();
                cgSdkReady = true;
                const sdkGame = cgGetSdkGame();
                if (sdkGame) {
                    if (typeof sdkGame.loadingStop === "function") {
                        try { sdkGame.loadingStop(); } catch (e) {}
                    }
                    cgApplySdkSettings(sdkGame.settings);
                    if (typeof sdkGame.addSettingsChangeListener === "function") {
                        sdkGame.addSettingsChangeListener(cgApplySdkSettings);
                    }
                    try {
                        const cgName = sdkGame.user && sdkGame.user.username ? String(sdkGame.user.username) : "";
                        const clean = cgName.replace(/[^a-zA-Z0-9 _\-]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
                        if (clean) window.__cgSuggestedName = clean;
                    } catch (e) {}
                }
                cgSyncGameplayState();
                if (cgHappyTimePending) {
                    cgHappyTimePending = false;
                    cgHappyTime();
                }
            }
        } catch (error) {
            cgHandleSdkFailure(error);
        }
    }
    initCrazyGamesSDK();

    // --- CANVAS SFONDO ARCADE ---
    const bgCanvas = document.getElementById("bgCanvas");
    if (bgCanvas) {
        const ctx = bgCanvas.getContext("2d");
        let canvasWidth = 0;
        let canvasHeight = 0;
        let lastFrameTime = 0;
        let gridOffset = 0;
        let particles = [];
        const shockwaves = [];
        let ambientX = window.innerWidth * 0.5;
        let ambientY = window.innerHeight * 0.42;

        let renderQuality = 1;
        let emaFrameMs = 16.7;
        let qualityCheckCounter = 0;
        function resizeArena() {
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * renderQuality;
            canvasWidth = window.innerWidth;
            canvasHeight = window.innerHeight;
            bgCanvas.width = Math.round(canvasWidth * dpr);
            bgCanvas.height = Math.round(canvasHeight * dpr);
            bgCanvas.style.width = canvasWidth + "px";
            bgCanvas.style.height = canvasHeight + "px";
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const particleCount = Math.min(24, Math.max(12, Math.floor(canvasWidth * canvasHeight / 22000)));
            while (particles.length < particleCount) particles.push({});
            particles.length = particleCount;
            particles.forEach(particle => {
                particle.x = Math.random() * canvasWidth;
                particle.y = Math.random() * canvasHeight;
                particle.radius = 1 + Math.random() * 2.2;
                particle.phase = Math.random() * Math.PI * 2;
                particle.drift = 0.25 + Math.random() * 0.8;
                particle.depth = 0.18 + Math.random() * 0.82;
            });
        }

        let arenaFrame = 0;
        function drawArena(timestamp) {
            arenaFrame = 0;
            if (document.hidden) return;
            const rawDt = lastFrameTime ? timestamp - lastFrameTime : 16.7;
            emaFrameMs = emaFrameMs * 0.92 + Math.min(rawDt, 100) * 0.08;
            const frameScale = lastFrameTime ? Math.min(2, rawDt / 16.67) : 1;
            lastFrameTime = timestamp;
            if (++qualityCheckCounter >= 120) {
                qualityCheckCounter = 0;
                if (emaFrameMs > 27 && renderQuality > 0.6) {
                    renderQuality = Math.max(0.6, renderQuality - 0.2);
                    resizeArena();
                } else if (emaFrameMs < 15 && renderQuality < 1) {
                    renderQuality = Math.min(1, renderQuality + 0.2);
                    resizeArena();
                }
            }
            const fever = overdriveRemainingMs > 0;
            const comboEnergy = Math.min(1, comboCount / 80);
            const hue = (202 + comboCount * 1.15 + (fever ? 34 + Math.sin(timestamp / 180) * 12 : 0)) % 360;
            const speed = 0.25 + comboEnergy * 1.25 + (fever ? 1.6 : 0);
            const bgGrad = ctx.createLinearGradient(0, 0, canvasWidth * 0.25, canvasHeight);
            bgGrad.addColorStop(0, "#070b18");
            bgGrad.addColorStop(0.5, "#0c1230");
            bgGrad.addColorStop(1, "#160b2e");
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);

            const auraGrad = ctx.createRadialGradient(ambientX, ambientY, 0, ambientX, ambientY, Math.max(canvasWidth, canvasHeight) * 0.65);
            auraGrad.addColorStop(0, "hsla(" + hue + ", 85%, 60%, " + (0.10 + comboEnergy * 0.10 + (fever ? 0.10 : 0)) + ")");
            auraGrad.addColorStop(1, "hsla(" + hue + ", 85%, 60%, 0)");
            ctx.fillStyle = auraGrad;
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);

            ctx.fillStyle = "hsla(" + hue + ", 62%, 25%, " + (0.19 + comboEnergy * 0.12 + (fever ? 0.12 : 0)) + ")";
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);

            ctx.save();
            ctx.globalCompositeOperation = "screen";
            ctx.translate(ambientX, ambientY);
            ctx.rotate(Math.sin(timestamp / 5100) * 0.2 - 0.12);
            const beamWidth = Math.max(canvasWidth, canvasHeight) * 1.8;
            const beamAlpha = 0.025 + comboEnergy * 0.05 + (fever ? 0.075 : 0);
            ctx.fillStyle = "hsla(" + hue + ", 100%, 82%, " + beamAlpha + ")";
            ctx.fillRect(-beamWidth / 2, -canvasHeight * 0.035, beamWidth, canvasHeight * 0.07);
            ctx.restore();

            gridOffset = (gridOffset + speed * frameScale) % 72;
            ctx.lineWidth = 1;
            ctx.strokeStyle = "hsla(" + hue + ", 90%, 75%, " + (0.09 + comboEnergy * 0.08 + (fever ? 0.08 : 0)) + ")";
            ctx.beginPath();
            for (let x = -72 + gridOffset; x < canvasWidth + 72; x += 72) {
                ctx.moveTo(x, 0);
                ctx.lineTo(x, canvasHeight);
            }
            for (let y = -72 + gridOffset; y < canvasHeight + 72; y += 72) {
                ctx.moveTo(0, y);
                ctx.lineTo(canvasWidth, y);
            }
            ctx.stroke();

            for (const particle of particles) {
                particle.y -= speed * particle.drift * frameScale;
                if (particle.y < -4) {
                    particle.y = canvasHeight + 4;
                    particle.x = Math.random() * canvasWidth;
                }
                const pulse = (0.34 + Math.sin(timestamp / 420 + particle.phase) * 0.3) * particle.depth;
                ctx.beginPath();
                ctx.fillStyle = "hsla(" + (hue + particle.phase * 9) + ", 100%, 88%, " + pulse + ")";
                ctx.arc(particle.x, particle.y, particle.radius * particle.depth * (fever ? 1.25 : 1), 0, Math.PI * 2);
                ctx.fill();
            }

            for (let i = shockwaves.length - 1; i >= 0; i--) {
                const wave = shockwaves[i];
                wave.radius += (wave.speed || 4 + speed * 1.2) * frameScale;
                wave.alpha -= (wave.fade || 0.018) * frameScale;
                if (wave.alpha <= 0) {
                    shockwaves.splice(i, 1);
                    continue;
                }
                ctx.beginPath();
                ctx.strokeStyle = "hsla(" + wave.hue + ", 100%, 82%, " + wave.alpha + ")";
                ctx.lineWidth = Math.max(1, (wave.width || 4) * wave.alpha);
                ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
                ctx.stroke();
            }
            if (!document.hidden) arenaFrame = requestAnimationFrame(drawArena);
        }

        function startArenaLoop() {
            if (!arenaFrame && !document.hidden) arenaFrame = requestAnimationFrame(drawArena);
        }
        document.addEventListener("visibilitychange", () => {
            if (document.hidden && arenaFrame) {
                cancelAnimationFrame(arenaFrame);
                arenaFrame = 0;
            } else {
                startArenaLoop();
            }
        });
        resizeArena();
        window.addEventListener("resize", resizeArena);
        window.addEventListener("orientationchange", resizeArena);
        if (window.visualViewport) window.visualViewport.addEventListener("resize", resizeArena);
        window.addEventListener("pointermove", (event) => {
            ambientX += (event.clientX - ambientX) * 0.12;
            ambientY += (event.clientY - ambientY) * 0.12;
        }, { passive: true });
        window.addEventListener("pointerdown", (event) => {
            window.timeTapShockwave(event.clientX, event.clientY, (202 + comboCount * 1.15 + (overdriveRemainingMs > 0 ? 34 : 0)) % 360, 1);
            const target = event.target instanceof Element ? event.target : null;
            const isInteractiveTarget = target && target.closest("button, a, input, select, textarea, [role='button'], .modal-card");
            if (menu && menu.style.display !== "none" && !running && !isInteractiveTarget) {
                playSynthEffect("ambient-tap");
            }
        });
        window.timeTapShockwave = (x, y, hue, strength) => {
            const power = strength || 1;
            [0, 1].forEach((index) => {
                if (shockwaves.length >= 6) shockwaves.shift();
                shockwaves.push({
                    x: x,
                    y: y,
                    radius: index === 0 ? 8 : 16,
                    alpha: index === 0 ? 0.82 : 0.48,
                    hue: hue,
                    speed: (index === 0 ? 6.4 : 4.7) * power,
                    fade: index === 0 ? 0.021 : 0.015,
                    width: index === 0 ? 5 : 2.5
                });
            });
        };
        startArenaLoop();
    }

    function cgGameplayStart() {
        if (document.hidden || cgAudioMutedByFocus) return;
        cgAudioPausedByGame = false;
        cgApplyAudioPolicy();
        if (cgGameplayActive) return;
        cgGameplayActive = true;
        cgSyncGameplayState();
    }

    function cgGameplayStop() {
        if (!cgGameplayActive) return;
        cgGameplayActive = false;
        cgSyncGameplayState();
    }

    function cgHappyTime() {
        if (!cgSdkReady) {
            if (window.CrazyGames && window.CrazyGames.SDK) cgHappyTimePending = true;
            return;
        }
        try {
            const sdkGame = cgGetSdkGame();
            if (sdkGame) sdkGame.happytime();
        } catch (e) {}
    }

    function cgMuteForAd() {
        cgAudioMutedByAd = true;
        cgApplyAudioPolicy();
    }

    function cgUnmuteAfterAd() {
        cgAudioMutedByAd = false;
        cgApplyAudioPolicy();
    }

    function cgShowMidgameAd(onComplete) {
        if (!cgSdkReady || !window.CrazyGames || !window.CrazyGames.SDK || !window.CrazyGames.SDK.ad) {
            if (onComplete) onComplete();
            return;
        }
        try {
            window.CrazyGames.SDK.ad.requestAd("midgame", {
                adStarted: () => {
                    cgMuteForAd();
                },
                adFinished: () => {
                    cgUnmuteAfterAd();
                    if (onComplete) onComplete();
                },
                adError: () => {
                    cgUnmuteAfterAd();
                    if (onComplete) onComplete();
                }
            });
        } catch (e) {
            cgUnmuteAfterAd();
            if (onComplete) onComplete();
        }
    }

    function cgShowRewardedAd(onRewardGranted, onFailedOrSkipped) {
        if (!cgSdkReady || !window.CrazyGames || !window.CrazyGames.SDK || !window.CrazyGames.SDK.ad) {
            if (onFailedOrSkipped) onFailedOrSkipped();
            return;
        }
        try {
            window.CrazyGames.SDK.ad.requestAd("rewarded", {
                adStarted: () => {
                    cgMuteForAd();
                },
                adFinished: () => {
                    cgUnmuteAfterAd();
                    if (onRewardGranted) onRewardGranted();
                },
                adError: () => {
                    cgUnmuteAfterAd();
                    if (onFailedOrSkipped) onFailedOrSkipped();
                }
            });
        } catch (e) {
            cgUnmuteAfterAd();
            if (onFailedOrSkipped) onFailedOrSkipped();
        }
    }

    const onboardingScreen = document.getElementById("onboardingScreen");
    const usernameInput = document.getElementById("usernameInput");
    const onboardingErrorMsg = document.getElementById("onboardingErrorMsg");
    const saveProfileBtn = document.getElementById("saveProfileBtn");

    const profileCornerBtn = document.getElementById("profileCornerBtn");
    const homeProfileName = document.getElementById("homeProfileName");
    const homeProfileTitle = document.getElementById("homeProfileTitle");

    const homeXpWidget = document.getElementById("homeXpWidget");
    const homeXpRank = document.getElementById("homeXpRank");
    const homeXpNums = document.getElementById("homeXpNums");
    const homeXpFill = document.getElementById("homeXpFill");

    const leaderboardBtn = document.getElementById("leaderboardBtn");
    const leaderboardModal = document.getElementById("leaderboardModal");
    const closeLeaderboardBtn = document.getElementById("closeLeaderboardBtn");
    const yourRankBanner = document.getElementById("yourRankBanner");
    const leaderboardListContainer = document.getElementById("leaderboardListContainer");

    const profileModal = document.getElementById("profileModal");
    const closeProfileBtn = document.getElementById("closeProfileBtn");
    const profileModalUsername = document.getElementById("profileModalUsername");
    const profileModalStats = document.getElementById("profileModalStats");
    const equippedTitleLabel = document.getElementById("equippedTitleLabel");
    const profileBestScore = document.getElementById("profileBestScore");
    const profileBestCombo = document.getElementById("profileBestCombo");
    const profileCurrentRank = document.getElementById("profileCurrentRank");

    const editUsernameBtn = document.getElementById("editUsernameBtn");
    const editUsernameBox = document.getElementById("editUsernameBox");
    const newUsernameInput = document.getElementById("newUsernameInput");
    const editUsernameErrorMsg = document.getElementById("editUsernameErrorMsg");
    const confirmUsernameChangeBtn = document.getElementById("confirmUsernameChangeBtn");
    const cancelUsernameChangeBtn = document.getElementById("cancelUsernameChangeBtn");

    const playBtn = document.getElementById("playBtn");
    const discardSavedBtn = document.getElementById("discardSavedBtn");
    const confirmNewRunModal = document.getElementById("confirmNewRunModal");
    const confirmNewRunYesBtn = document.getElementById("confirmNewRunYesBtn");
    const confirmNewRunNoBtn = document.getElementById("confirmNewRunNoBtn");

    const menu = document.getElementById("menu");
    const game = document.getElementById("game");
    function isCompactTouchLandscape() {
        return window.innerWidth > window.innerHeight && window.innerWidth <= 900 && window.innerHeight <= 500
            && (window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
    }
    function updateHomeLayout() {
        if (!menu) return;
        const compactLandscape = isCompactTouchLandscape();
        menu.classList.toggle("compact-landscape-home", compactLandscape);
        if (getComputedStyle(menu).display !== "none") {
            menu.style.display = compactLandscape ? "grid" : "flex";
        }
    }
    function showHomeMenu() {
        if (!menu) return;
        updateHomeLayout();
        menu.style.display = isCompactTouchLandscape() ? "grid" : "flex";
    }
    window.addEventListener("resize", updateHomeLayout);
    if (game) game.addEventListener("contextmenu", (event) => event.preventDefault());
    const timerCircle = document.getElementById("timerCircle");
    const timerRingProgress = document.getElementById("timerRingProgress");
    const countdown = document.getElementById("countdown");
    const scoreText = document.getElementById("score");
    const comboText = document.getElementById("combo");

    const gameOverScreen = document.getElementById("gameOverScreen");
    const finalScore = document.getElementById("finalScore");
    const finalRecord = document.getElementById("finalRecord");
    const finalCombo = document.getElementById("finalCombo");
    const playAgainBtn = document.getElementById("playAgainBtn");
    const homeBtn = document.getElementById("homeBtn");
    const postGameItemPromptModal = document.getElementById("postGameItemPromptModal");
    const newRecordMessage = document.getElementById("newRecordMessage");
    const xpEarnedBadge = document.getElementById("xpEarnedBadge");
    const goRankFrom = document.getElementById("goRankFrom");
    const goXpProgressText = document.getElementById("goXpProgressText");
    const goRankTo = document.getElementById("goRankTo");
    const goXpBarFill = document.getElementById("goXpBarFill");

    const pauseBtn = document.getElementById("pauseBtn");
    const pauseOverlay = document.getElementById("pauseOverlay");
    const resumeBtn = document.getElementById("resumeBtn");
    const quitToHomeBtn = document.getElementById("quitToHomeBtn");

    const settingsBtn = document.getElementById("settingsBtn");
    const settingsModal = document.getElementById("settingsModal");
    const closeSettingsBtn = document.getElementById("closeSettingsBtn");
    const audioToggleBtn = document.getElementById("audioToggleBtn");

    const rankUpCelebration = document.getElementById("rankUpCelebration");
    const fireworksContainer = document.getElementById("fireworksContainer");
    const celebrationRankName = document.getElementById("celebrationRankName");
    const celebrationTitleUnlocked = document.getElementById("celebrationTitleUnlocked");
    const claimRankBtn = document.getElementById("claimRankBtn");

    let specialMessage = document.getElementById("specialMessage");
    if (!specialMessage) {
        specialMessage = document.createElement("div");
        specialMessage.id = "specialMessage";
        document.body.appendChild(specialMessage);
    }

    let homeXpNextLevel = document.getElementById("homeXpNextLevel");
    if (!homeXpNextLevel && homeXpWidget) {
        const topRow = homeXpWidget.querySelector(".home-xp-top");
        if (topRow) {
            homeXpNextLevel = document.createElement("span");
            homeXpNextLevel.id = "homeXpNextLevel";
            homeXpNextLevel.className = "home-xp-next";
            topRow.appendChild(homeXpNextLevel);
        }
    }

    const LOCALE = "it-IT";
    const PAUSE_STATE_KEY = "timeTapSavedPausedState";
    const MAX_TIME = 8.0;
    const RING_CIRCUMFERENCE = 427.25;
    const MAX_LEVEL = 100;
    let MAX_XP = 340000000;
    const PAUSE_COOLDOWN_MS = 10000;
    const GAMEPLAY_SAFE_TOP = 96;

    const userAgentMobile = /Android|iPhone|iPad|iPod|Tablet|Mobile/i.test(navigator.userAgent || "");
    const macIntelTouch = navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1;
    const hasTouchInput = (navigator.maxTouchPoints || 0) > 0 ||
        ("ontouchstart" in window) ||
        (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
        userAgentMobile || macIntelTouch;
    function applyResponsiveScale() {
        const width = Math.max(1, Number(window.innerWidth) || 1);
        const height = Math.max(1, Number(window.innerHeight) || 1);
        const shortSide = Math.min(width, height);
        const coarsePointer = Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
        const isMobileOrTablet = coarsePointer || shortSide < 900;
        const canScale = isMobileOrTablet && (coarsePointer || width <= 900);
        let scale = 1;
        if (canScale) {
            let baseWidth = 390;
            let baseHeight = 844;
            if (width < height && width >= 768) {
                baseWidth = 768;
                baseHeight = 1024;
            } else if (width >= height) {
                baseWidth = height < 600 ? 844 : 1024;
                baseHeight = height < 600 ? 390 : 768;
            }
            const minScale = width < height && width < 768 ? 1 : 0.9;
            scale = Math.max(minScale, Math.min(1.12, width / baseWidth, height / baseHeight));
        }
        if (Math.min(width, height) <= 768 && hasTouchInput) {
            scale = Math.min(1.03, Math.max(0.9, scale) * 1.03);
        }
        document.documentElement.style.setProperty("--responsive-scale", scale.toFixed(3));
        document.documentElement.dataset.deviceLayout = isMobileOrTablet ? "mobile-tablet" : "desktop";
        document.documentElement.dataset.phoneDevice = width <= 600 && (hasTouchInput || coarsePointer) ? "true" : "false";
        return scale;
    }
    function getResponsiveScale() {
        const scale = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--responsive-scale"));
        return Number.isFinite(scale) && scale > 0 ? scale : 1;
    }
    applyResponsiveScale();
    window.addEventListener("resize", applyResponsiveScale, { passive: true });
    window.addEventListener("orientationchange", applyResponsiveScale, { passive: true });
    const isMobileDevice = userAgentMobile || macIntelTouch ||
        Boolean(navigator.userAgentData && navigator.userAgentData.mobile) ||
        (hasTouchInput && Math.min(window.innerWidth, window.innerHeight) <= 600);
    const isDesktop = window.innerWidth >= 768 && !isMobileDevice;
    MAX_XP = isDesktop ? 11000000 : 340000000;
    const pcXPBonusBadgeLabel = isDesktop ? " | PC BONUS +25% XP" : "";
    function getTimerWrapperSize() {
        if (hasTouchInput && window.innerWidth <= 600 && window.innerWidth <= window.innerHeight) {
            return Math.max(165, Math.min(220, window.innerWidth * 0.44)) * getResponsiveScale();
        }
        if (hasTouchInput || window.innerWidth <= 900) {
            return Math.max(150, Math.min(200, window.innerWidth * 0.4)) * getResponsiveScale();
        }
        return Math.max(130, Math.min(162, window.innerWidth * 0.34));
    }
    function getPlayButtonSize(type) {
        if (isDesktop) {
            return (type === "red" || type === "bomb") ? 178 : 215;
        }
        if (hasTouchInput && window.innerWidth <= 600) {
            if (window.innerWidth > window.innerHeight && window.innerHeight <= 500) {
                return Math.max(112, Math.min(130, window.innerWidth * 0.215)) * getResponsiveScale();
            }
            return Math.max(118, Math.min(150, window.innerWidth * 0.315)) * getResponsiveScale();
        }
        if (hasTouchInput || window.innerWidth <= 900) {
            return Math.max(100, Math.min(126, window.innerWidth * 0.26)) * getResponsiveScale();
        }
        return 184;
    }
    function getViewportSize() {
        const root = document.documentElement;
        return {
            width: Math.max(1, Number(window.innerWidth) || Number(root.clientWidth) || 1),
            height: Math.max(1, Number(window.innerHeight) || Number(root.clientHeight) || 1)
        };
    }
    const baseTime = isDesktop ? 4.0 : 2.5;
    let time = baseTime;
    if (timerCircle) {
        timerCircle.textContent = time.toFixed(1);
    }

    let score = 0;
let comboCount = 0;
let maxComboRun = 0;
let running = false;
let isPaused = false;
let isResumingCountdown = false;
let doubleBonus = false;
let isFrozen = false;
let isSlowMo = false;
let isAnimatingRecord = false;
let secondChanceUsed = false;
let normalSpawnsSinceLastSpecial = 8;
let lastRunBaseEarnedXP = 0;
let runXpBoostApplied = false;
let freezeRemainingMs = 0;
let slowMoRemainingMs = 0;
let doubleBonusRemainingMs = 0;
let overdriveRemainingMs = 0;
let feverMusicTimer = 0;
let feverNoteStep = 0;
let pauseCooldownUntil = 0;
let autoStartNewRunAfterSummary = false;
let pendingResultsAfterPrompt = false;
let ostrichTotemActiveRun = false;
let pendingOstrichActivation = false;
let gameLoopInterval = null;
const countdownTimeouts = [];
let messageTimeout = null;
let panicTickCounter = 0;
let lastKnownXP = 0;
let lastDisplayedTimeStr = "";
let lastTimerVisualState = "";
const fxCanvas = document.getElementById("fxCanvas");
const fxContext = fxCanvas ? fxCanvas.getContext("2d", { alpha: true }) : null;
const fxParticles = [];
const fxShockwaves = [];
const fxRays = [];
const fxTexts = [];
const fxParticlePool = [];
const MAX_FX_PARTICLES = 16;
let fxWidth = 0;
let fxHeight = 0;
let fxPixelRatio = 1;
let fxLastFrame = 0;
let fxCanvasHasContent = false;
let fxFrameId = 0;
let screenShakeFrame = 0;
let screenShakeCleanup = null;

function requestFxFrame() {
    if (fxContext && !fxFrameId && !document.hidden) {
        fxFrameId = requestAnimationFrame(drawFxFrame);
    }
}

function resizeFxCanvas() {
    if (!fxCanvas || !fxContext) return;
    fxPixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    fxWidth = window.innerWidth;
    fxHeight = window.innerHeight;
    fxCanvas.width = Math.round(fxWidth * fxPixelRatio);
    fxCanvas.height = Math.round(fxHeight * fxPixelRatio);
    fxContext.setTransform(fxPixelRatio, 0, 0, fxPixelRatio, 0, 0);
    fxCanvasHasContent = false;
    requestFxFrame();
}

function addFxShockwave(x, y, color, delay = 0, width = 3) {
    fxShockwaves.push({ x, y, color, delay, age: 0, radius: 5, width, maxAge: 0.58 });
    if (fxShockwaves.length > 8) fxShockwaves.shift();
    requestFxFrame();
}

function emitFxBurst(x, y, color, count = 14, power = 1) {
    if (!fxContext || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const available = Math.max(0, MAX_FX_PARTICLES - fxParticles.length);
    const particleCount = Math.min(available, Math.max(0, count));
    for (let i = 0; i < particleCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (90 + Math.random() * 300) * power;
        const particle = fxParticlePool.pop() || {};
        particle.x = x;
        particle.y = y;
        particle.vx = Math.cos(angle) * speed;
        particle.vy = Math.sin(angle) * speed - 70 * power;
        particle.gravity = 420 + Math.random() * 260;
        particle.size = 2 + Math.random() * 5;
        particle.rotation = Math.random() * Math.PI * 2;
        particle.spin = (Math.random() - 0.5) * 12;
        particle.life = 0.38 + Math.random() * 0.42;
        particle.maxLife = 0.8;
        particle.color = color;
        particle.shard = Math.random() > 0.35;
        fxParticles.push(particle);
    }
    addFxShockwave(x, y, color, 0, 3 + power * 2);
    requestFxFrame();
    return true;
}

function emitFxText(x, y, text, color, size = 27) {
    if (!fxContext) return false;
    fxTexts.push({ x, y, text: String(text), color, size, age: 0, maxAge: 0.62, vy: -42 });
    if (fxTexts.length > 12) fxTexts.shift();
    requestFxFrame();
    return true;
}

function emitFxMilestone(x, y, text, color, strength = 1) {
    emitFxBurst(x, y, color, 34, strength);
    addFxShockwave(x, y, color, 0.04, 5);
    addFxShockwave(x, y, "#ffffff", 0.11, 2);
    fxRays.push({ x, y, color, age: 0, maxAge: 0.42, count: 14 });
    if (fxRays.length > 4) fxRays.shift();
    emitFxText(x, y - 24, text, color, 34);
    triggerScreenShake(strength >= 1.25 ? 4 : 2.5);
}

function drawFxFrame(timestamp) {
    fxFrameId = 0;
    if (!fxContext || document.hidden) return;
    if (timestamp - fxLastFrame < 16.6) {
        requestFxFrame();
        return;
    }
    const delta = fxLastFrame ? Math.min(0.04, (timestamp - fxLastFrame) / 1000) : 1 / 60;
    fxLastFrame = timestamp;

    if (!fxParticles.length && !fxShockwaves.length && !fxRays.length && !fxTexts.length) {
        if (fxCanvasHasContent) {
            fxContext.clearRect(0, 0, fxWidth, fxHeight);
            fxCanvasHasContent = false;
        }
        return;
    }

    fxContext.clearRect(0, 0, fxWidth, fxHeight);
    fxCanvasHasContent = true;
    for (let i = 0; i < fxParticles.length;) {
        const particle = fxParticles[i];
        particle.life -= delta;
        if (particle.life <= 0) {
            fxParticlePool.push(particle);
            fxParticles[i] = fxParticles[fxParticles.length - 1];
            fxParticles.pop();
            continue;
        }
        particle.vy += particle.gravity * delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.rotation += particle.spin * delta;
        fxContext.save();
        fxContext.globalAlpha = Math.min(1, particle.life / particle.maxLife);
        fxContext.fillStyle = particle.color;
        fxContext.translate(particle.x, particle.y);
        fxContext.rotate(particle.rotation);
        if (particle.shard) {
            fxContext.fillRect(-particle.size / 2, -particle.size * 1.25, particle.size, particle.size * 2.5);
        } else {
            fxContext.beginPath();
            fxContext.arc(0, 0, particle.size / 2, 0, Math.PI * 2);
            fxContext.fill();
        }
        fxContext.restore();
        i++;
    }

    for (let i = fxShockwaves.length - 1; i >= 0; i--) {
        const wave = fxShockwaves[i];
        wave.delay -= delta;
        if (wave.delay > 0) continue;
        wave.age += delta;
        if (wave.age >= wave.maxAge) {
            fxShockwaves.splice(i, 1);
            continue;
        }
        const progress = wave.age / wave.maxAge;
        fxContext.save();
        fxContext.globalAlpha = 1 - progress;
        fxContext.strokeStyle = wave.color;
        fxContext.lineWidth = wave.width * (1 - progress * 0.65);
        fxContext.beginPath();
        fxContext.arc(wave.x, wave.y, 8 + progress * 105, 0, Math.PI * 2);
        fxContext.stroke();
        fxContext.restore();
    }

    for (let i = fxRays.length - 1; i >= 0; i--) {
        const rays = fxRays[i];
        rays.age += delta;
        if (rays.age >= rays.maxAge) {
            fxRays.splice(i, 1);
            continue;
        }
        const progress = rays.age / rays.maxAge;
        fxContext.save();
        fxContext.globalAlpha = Math.sin(progress * Math.PI) * 0.65;
        fxContext.strokeStyle = rays.color;
        fxContext.lineWidth = 2;
        for (let j = 0; j < rays.count; j++) {
            const angle = (Math.PI * 2 * j) / rays.count;
            const inner = 28 + progress * 24;
            const outer = 105 + progress * 70;
            fxContext.beginPath();
            fxContext.moveTo(rays.x + Math.cos(angle) * inner, rays.y + Math.sin(angle) * inner);
            fxContext.lineTo(rays.x + Math.cos(angle) * outer, rays.y + Math.sin(angle) * outer);
            fxContext.stroke();
        }
        fxContext.restore();
    }

    for (let i = fxTexts.length - 1; i >= 0; i--) {
        const text = fxTexts[i];
        text.age += delta;
        if (text.age >= text.maxAge) {
            fxTexts.splice(i, 1);
            continue;
        }
        const progress = text.age / text.maxAge;
        const pop = progress < 0.2 ? 0.2 - progress : 0;
        fxContext.save();
        fxContext.globalAlpha = Math.min(1, (1 - progress) * 1.7);
        fxContext.font = text.size + "px 'Lilita One', 'Fredoka', sans-serif";
        fxContext.textAlign = "center";
        fxContext.textBaseline = "middle";
        fxContext.lineJoin = "round";
        fxContext.lineWidth = 5;
        fxContext.strokeStyle = "#10182b";
        fxContext.fillStyle = text.color;
        fxContext.translate(text.x, text.y + text.vy * text.age);
        fxContext.scale(1 + pop, 1 + pop);
        fxContext.strokeText(text.text, 0, 0);
        fxContext.fillText(text.text, 0, 0);
        fxContext.restore();
    }
    requestFxFrame();
}

window.timeTapFx = {
    burst: emitFxBurst,
    text: emitFxText,
    milestone: emitFxMilestone
};

resizeFxCanvas();
window.addEventListener("resize", resizeFxCanvas);
document.addEventListener("visibilitychange", () => {
    if (document.hidden && fxFrameId) {
        cancelAnimationFrame(fxFrameId);
        fxFrameId = 0;
    } else if (fxParticles.length || fxShockwaves.length || fxRays.length || fxTexts.length) {
        requestFxFrame();
    }
});

let playerUsername = localStorage.getItem("timeTapUsername") || "";
let record = Number(localStorage.getItem("record")) || 0;
let bestCombo = Number(localStorage.getItem("bestCombo")) || 0;
let gamesPlayed = Number(localStorage.getItem("gamesPlayed")) || 0;
let totalScoreAccumulated = Number(localStorage.getItem("totalScoreAccumulated")) || 0;
let storedBonusXP = Number(localStorage.getItem("storedBonusXP")) || 0;
let highestCelebratedLevel = Number(localStorage.getItem("highestCelebratedLevel")) || 1;
let lastHappyTimeTier = highestCelebratedLevel;
const LEVELS_CONFIG = [];
const EXPONENT = 3.2;
function levelXpRequirement(lv) {
if (lv <= 1) return 0;
if (isDesktop) {
const bands = [[11, 20000], [21, 50000], [41, 90000], [61, 120000], [81, 135000], [101, 150000]];
let req = 0;
let prev = 1;
for (const b of bands) {
if (lv < b[0]) return req + b[1] * (lv - prev);
req += b[1] * (b[0] - prev);
prev = b[0];
}
return req;
}
const ratio = (lv - 1) / (MAX_LEVEL - 1);
return Math.round(250000000 * Math.pow(ratio, EXPONENT) * (4 / 3));
}
for (let lv = 1; lv <= MAX_LEVEL; lv++) {
LEVELS_CONFIG.push({
level: lv,
name: "LEVEL " + lv,
xpRequired: levelXpRequirement(lv)
});
}
const LB_STYLE_MAP = {
col_gold: "name-style-gold",
col_emerald: "name-style-emerald",
col_cyan: "name-style-cyan",
col_amethyst: "name-style-amethyst",
col_inferno: "name-style-inferno",
col_diamond: "name-style-diamond",
col_rainbow: "rainbow-master-text",
font_arcade: "name-font-arcade",
font_chubby: "name-font-chubby",
font_bubble: "name-font-bubble",
font_wide: "name-font-wide",
font_pixel: "name-font-pixel",
font_mono: "name-font-mono",
font_italic: "name-font-italic-script",
font_serif: "name-font-serif",
font_gothic: "name-font-gothic"
};
const LB_SYMBOL_MAP = {
sym_star: "★ ",
sym_bolt: "⚡ ",
sym_fire: "🔥 ",
sym_cool: "😎 ",
sym_devil: "😈 ",
sym_alien: "👾 ",
sym_skull: "💀 ",
sym_crown: "👑 "
};
function fmtNum(n) {
return Number(n || 0).toLocaleString(LOCALE);
}
function formatProgress(current, total) {
const lang = (navigator.language || "").toLowerCase();
const timezone = (Intl.DateTimeFormat().resolvedOptions().timeZone || "").toLowerCase();
const connector = lang.startsWith("it") || timezone.includes("rome") ? "di" : "of";
return fmtNum(current) + " " + connector + " " + fmtNum(total);
}
function localizedUiText(italianText, englishText) {
return englishText;
}
function sbHeaders(extra = {}) {
return Object.assign({
"apikey": SUPABASE_KEY,
"Authorization": "Bearer " + SUPABASE_KEY,
"Content-Type": "application/json"
}, extra);
}
function sanitizeUsernameKey(name) {
return name.trim().replace(/\s+/g, " ").slice(0, 24);
}
function generateProBaseUsername() {
const prefixes = [
"APEX", "NOVA", "SHADOW", "TITAN", "CYBER", "VORTEX", "HYPER", "STORM",
"ALPHA", "OMEGA", "FROST", "BLAZE", "CHRONO", "ZENITH", "PHANTOM", "ECLIPSE",
"SONIC", "COBALT", "KRYPTON", "NEXUS", "ONYX", "SOLAR", "VECTOR", "AERO"
];
const suffixes = [
"VIPER", "STRIKER", "HUNTER", "BLADE", "FALCON", "WOLF", "KNIGHT", "PULSE",
"GHOST", "HAWK", "RANGER", "SPARK", "DRIFT", "CORE", "REAPER", "RAVEN",
"SPECTRE", "SHIELD", "LANCE", "SURGE", "SNIPER", "PILOT", "SHARD", "BOLT"
];
const p = prefixes[Math.floor(Math.random() * prefixes.length)];
const s = suffixes[Math.floor(Math.random() * suffixes.length)];
return p + "_" + s;
}
async function generateUniqueProUsername() {
const baseName = generateProBaseUsername();
if (await checkUsernameAvailable(baseName)) {
return baseName;
}
let counter = 2;
while (counter <= 9999) {
const candidate = baseName + counter;
if (await checkUsernameAvailable(candidate)) {
return candidate;
}
counter++;
}
return baseName + "_" + Date.now().toString().slice(-4);
}
function containsProfanity(rawName) {
if (!rawName) return false;
const normalized = rawName
.toUpperCase()
.replace(/0/g, "O")
.replace(/1/g, "I")
.replace(/3/g, "E")
.replace(/4/g, "A")
.replace(/5/g, "S")
.replace(/7/g, "T")
.replace(/8/g, "B")
.replace(/[^A-Z]/g, "");
const reversed = normalized.split("").reverse().join("");
const bannedWords = [
"CAZZ", "MERD", "STRONZ", "PUTTAN", "TROIA", "TROIE", "VAFANC", "VAFFANC",
"COGLION", "MINCHI", "FICA", "FIGA", "PORCOD", "PORCAM", "DIOCAN", "DIOPORC",
"MADONNAP", "BASTARD", "BOCCIN", "POMPIN", "SBORR", "CULATTON", "FROC", "NEGR",
"HANDICAPP", "MONGOLOID", "RITARDAT", "ZOCCOL", "BALDRACC", "PUTTANI",
"FUCK", "SHIT", "BITCH", "ASSHOLE", "DICK", "COCK", "PUSSY", "CUNT",
"NIGGA", "NIGGER", "FAGGOT", "WHORE", "SLUT", "MOTHERFUCK", "RETARD", "WANKER",
"PUTA", "PUTO", "MIERDA", "CABRON", "PENDEJO", "GILIPOLLAS", "JODER", "COJONES",
"MARICON", "VERGA", "CHINGA", "CARALHO", "FODASE", "BUCETA", "PORRA", "MERDA",
"PUTAIN", "MERDE", "CONNARD", "SALOPE", "ENCULE", "BITE", "COUILLE", "FOUTRE", "NIQUE", "BATARD",
"SCHEISSE", "ARSCHLOCH", "HURE", "SCHLAMPE", "FICK", "WICHSER", "HUSO", "MISSGEBURT"
];
return bannedWords.some(word => normalized.includes(word) || reversed.includes(word));
}
function showErrorBox(el, msg) {
if (!el) return;
el.textContent = msg;
el.style.cssText = "color:#fecaca;background:rgba(153,27,27,0.92);border:3px solid #f87171;border-radius:16px;padding:8px 14px;font-size:15px;text-align:center;display:block;width:100%;font-family:'Lilita One','Fredoka',sans-serif;";
}
function hideErrorBox(el) {
if (!el) return;
el.textContent = "";
el.style.display = "none";
}
async function checkUsernameAvailable(cleanName) {
try {
const url = SUPABASE_URL + "/rest/v1/players?username=eq." + encodeURIComponent(cleanName) + "&select=username";
const res = await fetch(url, { headers: sbHeaders() });
if (!res.ok) return true;
const rows = await res.json();
return Array.isArray(rows) && rows.length === 0;
} catch (e) {
return true;
}
}
function getCurrentEquippedCosmetics() {
let styles = { color: "default", font: "", symbol: "" };
try {
const rawProg = localStorage.getItem("timeTapProgressionState_v3") || localStorage.getItem("timeTapProgressionState_v2");
if (rawProg) {
const parsed = JSON.parse(rawProg);
styles.color = parsed.equippedColor || "default";
styles.font = parsed.equippedFont || "";
styles.symbol = parsed.equippedSymbol || "";
}
} catch (e) {}
return styles;
}
async function syncPlayerToCloud(usernameToSave, oldUsernameToRemove = "") {
if (!usernameToSave || containsProfanity(usernameToSave)) return;
const currentXP = calculateTotalXP();
const { currentTier } = getCurrentAndNextTier(currentXP);
const styles = getCurrentEquippedCosmetics();
const currentPlatform = isDesktop ? "pc" : "mobile";
try {
await fetch(SUPABASE_URL + "/rest/v1/rpc/submit_player_score", {
method: "POST",
headers: sbHeaders(),
body: JSON.stringify({
p_username: usernameToSave,
p_record: record,
p_best_combo: bestCombo,
p_level: currentTier.level,
p_old_username: oldUsernameToRemove || "",
p_color: styles.color,
p_font: styles.font,
p_symbol: styles.symbol,
p_platform: currentPlatform
})
});
} catch (e) {}
}
let currentLeaderboardMode = "record";
let currentLeaderboardPlatform = isDesktop ? "pc" : "mobile";
const oldPlatScreen = document.getElementById("platformLeaderboardScreen");
if (oldPlatScreen) oldPlatScreen.remove();
let chooseLeaderboardModal = document.getElementById("chooseLeaderboardModal");
if (!chooseLeaderboardModal) {
chooseLeaderboardModal = document.createElement("div");
chooseLeaderboardModal.id = "chooseLeaderboardModal";
chooseLeaderboardModal.className = "modal-overlay";
chooseLeaderboardModal.style.zIndex = "800";
const card = document.createElement("div");
card.className = "modal-card";
const header = document.createElement("div");
header.className = "modal-header";
const title = document.createElement("h3");
title.id = "lbChoiceModalTitle";
title.textContent = isDesktop ? "PC LEADERBOARD" : "MOBILE LEADERBOARD";
const closeBtn = document.createElement("button");
closeBtn.className = "close-modal-btn";
closeBtn.textContent = "X";
closeBtn.addEventListener("click", () => {
playSynthEffect("click");
chooseLeaderboardModal.style.display = "none";
});
header.appendChild(title);
header.appendChild(closeBtn);
const switchDeviceBar = document.createElement("div");
switchDeviceBar.className = "lb-device-switch-row";
const switchDeviceBtn = document.createElement("button");
switchDeviceBtn.id = "lbSwitchDeviceBtn";
switchDeviceBtn.type = "button";
switchDeviceBtn.className = "lb-device-switch-btn";
switchDeviceBtn.addEventListener("click", () => {
playSynthEffect("click");
playSynthEffect("leaderboard");
playSynthEffect("whoosh");
const nextPlat = currentLeaderboardPlatform === "pc" ? "mobile" : "pc";
updateLeaderboardChoiceModalPlatform(nextPlat);
});
switchDeviceBar.appendChild(switchDeviceBtn);
const actions = document.createElement("div");
actions.className = "resume-actions";
const recordModeBtn = document.createElement("button");
recordModeBtn.className = "lb-choice-btn lb-choice-record";
recordModeBtn.textContent = "RECORD";
recordModeBtn.addEventListener("click", () => {
playSynthEffect("click");
chooseLeaderboardModal.style.display = "none";
openLeaderboardByMode("record", currentLeaderboardPlatform);
});
const comboModeBtn = document.createElement("button");
comboModeBtn.className = "lb-choice-btn lb-choice-combo";
comboModeBtn.textContent = "COMBO";
comboModeBtn.addEventListener("click", () => {
playSynthEffect("click");
chooseLeaderboardModal.style.display = "none";
openLeaderboardByMode("combo", currentLeaderboardPlatform);
});
actions.appendChild(recordModeBtn);
actions.appendChild(comboModeBtn);
card.appendChild(header);
card.appendChild(switchDeviceBar);
card.appendChild(actions);
chooseLeaderboardModal.appendChild(card);
document.body.appendChild(chooseLeaderboardModal);
}
function updateLeaderboardChoiceModalPlatform(platform) {
currentLeaderboardPlatform = platform;
const titleEl = document.getElementById("lbChoiceModalTitle");
const switchBtn = document.getElementById("lbSwitchDeviceBtn");
if (titleEl) {
titleEl.textContent = platform === "pc" ? "PC LEADERBOARD" : "MOBILE LEADERBOARD";
}
if (switchBtn) {
switchBtn.textContent = platform === "pc" ? "VIEW MOBILE" : "VIEW COMPUTER";
}
}
function ensureLeaderboardBackButton() {
if (!leaderboardModal) return;
const header = leaderboardModal.querySelector(".fullscreen-header");
if (!header) return;
let backBtn = document.getElementById("lbBackToChoiceBtn");
if (!backBtn) {
backBtn = document.createElement("button");
backBtn.id = "lbBackToChoiceBtn";
backBtn.type = "button";
backBtn.className = "lb-back-btn";
backBtn.textContent = "←";
backBtn.addEventListener("click", (e) => {
e.stopPropagation();
playSynthEffect("click");
playSynthEffect("whoosh");
leaderboardModal.style.display = "none";
updateLeaderboardChoiceModalPlatform(currentLeaderboardPlatform);
if (chooseLeaderboardModal) chooseLeaderboardModal.style.display = "flex";
});
const titleGroup = header.querySelector(".header-title-group");
if (titleGroup) {
titleGroup.insertBefore(backBtn, titleGroup.firstChild);
} else {
header.insertBefore(backBtn, header.firstChild);
}
}
}
function buildLeaderboardRowElement(p, idx, field, isMe, myLocalCosmetics) {
const pos = idx + 1;
const isCombo = field === "best_combo";
const val = Number(p[field] || 0);
const row = document.createElement("div");
row.className = "lb-row";
if (pos === 1) row.classList.add("top-1");
else if (pos === 2) row.classList.add("top-2");
else if (pos === 3) row.classList.add("top-3");
if (isMe) row.classList.add("is-me");
row.style.animationDelay = (idx * 0.03).toFixed(3) + "s";
const posEl = document.createElement("div");
posEl.className = "lb-pos";
posEl.textContent = String(pos);
const userInfo = document.createElement("div");
userInfo.className = "lb-user-info";
const nameSpan = document.createElement("span");
nameSpan.className = "lb-username";
const appliedColor = isMe ? myLocalCosmetics.color : (p.equipped_color || "default");
const appliedFont = isMe ? myLocalCosmetics.font : (p.equipped_font || "");
const appliedSymbol = isMe ? myLocalCosmetics.symbol : (p.equipped_symbol || "");
const prefix = LB_SYMBOL_MAP[appliedSymbol] || "";
nameSpan.textContent = prefix + formatTimeTapUsername(p.username);
if (LB_STYLE_MAP[appliedColor]) nameSpan.classList.add(LB_STYLE_MAP[appliedColor]);
if (LB_STYLE_MAP[appliedFont]) nameSpan.classList.add(LB_STYLE_MAP[appliedFont]);
userInfo.appendChild(nameSpan);
if (isMe) {
const youPill = document.createElement("span");
youPill.className = "lb-you-pill";
youPill.textContent = "YOU";
userInfo.appendChild(youPill);
}
const scoreBox = document.createElement("div");
scoreBox.className = "lb-score-box";
const scoreLabel = document.createElement("span");
scoreLabel.className = "lb-score-label";
scoreLabel.textContent = isCombo ? "MAX COMBO" : "BEST";
const scoreVal = document.createElement("span");
scoreVal.className = "lb-score-val";
scoreVal.textContent = fmtNum(val);
scoreBox.appendChild(scoreLabel);
scoreBox.appendChild(scoreVal);
row.appendChild(posEl);
row.appendChild(userInfo);
row.appendChild(scoreBox);
return row;
}
async function openLeaderboardByMode(mode, platform = currentLeaderboardPlatform) {
currentLeaderboardMode = mode;
currentLeaderboardPlatform = platform;
if (!leaderboardModal) return;
playSynthEffect("leaderboard");
playSynthEffect("whoosh");
ensureLeaderboardBackButton();
const platLabel = platform === "pc" ? "PC" : "MOBILE";
const headerTitle = leaderboardModal.querySelector(".fullscreen-header h2");
if (headerTitle) {
headerTitle.textContent = platLabel + " TOP 50 " + (mode === "combo" ? "COMBO" : "RECORD");
}
if (yourRankBanner) yourRankBanner.style.display = "block";
leaderboardModal.style.display = "flex";
await syncPlayerToCloud(playerUsername);
loadAndRenderTop50(mode, platform);
}
async function loadAndRenderTop50(mode = currentLeaderboardMode, platform = currentLeaderboardPlatform) {
if (!leaderboardListContainer) return;
const isCombo = mode === "combo";
const field = isCombo ? "best_combo" : "record";
const platLabel = platform === "pc" ? "COMPUTER" : "MOBILE";
leaderboardListContainer.className = "leaderboard-list-body";
leaderboardListContainer.removeAttribute("style");
leaderboardListContainer.innerHTML = "";
const loadingEl = document.createElement("div");
loadingEl.className = "lb-loading";
loadingEl.textContent = "LOADING TOP 50...";
leaderboardListContainer.appendChild(loadingEl);
if (yourRankBanner) {
yourRankBanner.className = "your-rank-banner";
yourRankBanner.removeAttribute("style");
yourRankBanner.textContent = "CHECKING YOUR RANK...";
}
try {
const url = SUPABASE_URL + "/rest/v1/players?select=username,equipped_color,equipped_font,equipped_symbol," + field + "&platform=eq." + platform + "&order=" + field + ".desc";
const res = await fetch(url, { headers: sbHeaders() });
if (!res.ok) throw new Error("Fetch failed");
const rawPlayers = await res.json();
const allPlayers = Array.isArray(rawPlayers)
? rawPlayers.filter(p => p && p.username && !containsProfanity(p.username))
: [];
leaderboardListContainer.innerHTML = "";
if (allPlayers.length === 0) {
const emptyEl = document.createElement("div");
emptyEl.className = "lb-loading";
emptyEl.textContent = "TAKE FIRST PLACE!";
leaderboardListContainer.appendChild(emptyEl);
if (yourRankBanner) yourRankBanner.textContent = "TAKE FIRST PLACE!";
return;
}
const myDevicePlat = isDesktop ? "pc" : "mobile";
const myIndex = allPlayers.findIndex(p => p.username === playerUsername && myDevicePlat === platform);
if (yourRankBanner) {
if (myIndex >= 0) {
yourRankBanner.textContent = "YOUR " + (isCombo ? "COMBO" : "RECORD") + " RANK " + formatProgress(myIndex + 1, allPlayers.length);
} else {
yourRankBanner.textContent = myDevicePlat === platform ? "PLAY A RUN TO ENTER THE RANKING!" : platLabel + " RANKING";
}
}
const myLocalCosmetics = getCurrentEquippedCosmetics();
const frag = document.createDocumentFragment();
allPlayers.slice(0, 50).forEach((p, idx) => {
const isMe = p.username === playerUsername && myDevicePlat === platform;
frag.appendChild(buildLeaderboardRowElement(p, idx, field, isMe, myLocalCosmetics));
});
leaderboardListContainer.appendChild(frag);
} catch (e) {
leaderboardListContainer.innerHTML = "";
const errEl = document.createElement("div");
errEl.className = "lb-loading";
errEl.textContent = "CONNECTION ERROR";
leaderboardListContainer.appendChild(errEl);
}
}
if (leaderboardBtn && chooseLeaderboardModal) {
leaderboardBtn.addEventListener("click", () => {
playSynthEffect("click");
playSynthEffect("whoosh");
updateLeaderboardChoiceModalPlatform(isDesktop ? "pc" : "mobile");
chooseLeaderboardModal.style.display = "flex";
});
}
if (closeLeaderboardBtn && leaderboardModal) {
closeLeaderboardBtn.addEventListener("click", (e) => {
e.stopPropagation();
playSynthEffect("click");
leaderboardModal.style.display = "none";
});
}
function calculateTotalXP() {
const xpFromGames = gamesPlayed * 600;
const xpFromRecord = Math.floor(record * 0.03);
const xpFromScore = Math.floor(totalScoreAccumulated * 0.012);
return Math.min(MAX_XP, xpFromGames + xpFromRecord + xpFromScore + storedBonusXP);
}
function getCurrentAndNextTier(currentXP) {
let currentTier = LEVELS_CONFIG[0];
let nextTier = LEVELS_CONFIG[1] || null;
for (let i = 0; i < LEVELS_CONFIG.length; i++) {
const item = LEVELS_CONFIG[i];
if (currentXP >= item.xpRequired) {
currentTier = item;
nextTier = LEVELS_CONFIG[i + 1] || null;
} else {
break;
}
}
return { currentTier, nextTier };
}
function computeSegmentPercent(xpVal) {
const { currentTier, nextTier } = getCurrentAndNextTier(xpVal);
if (!nextTier) return 100;
const span = nextTier.xpRequired - currentTier.xpRequired;
if (span <= 0) return 100;
return Math.max(0, Math.min(100, ((xpVal - currentTier.xpRequired) / span) * 100));
}
function hasSavedRun() {
const raw = localStorage.getItem(PAUSE_STATE_KEY);
if (!raw) return false;
try {
const saved = JSON.parse(raw);
return Boolean(saved && typeof saved.time === "number" && saved.time > 0);
} catch (e) {
return false;
}
}
function updateHomePlayButtonState() {
if (!playBtn) return;
if (hasSavedRun()) {
playBtn.textContent = localizedUiText("CONTINUA", "CONTINUE");
playBtn.classList.add("continue-mode");
if (discardSavedBtn) discardSavedBtn.style.display = "inline-block";
} else {
playBtn.textContent = localizedUiText("GIOCA", "PLAY");
playBtn.classList.remove("continue-mode");
if (discardSavedBtn) discardSavedBtn.style.display = "none";
}
}
function refreshAllProfileAndRankUI(animateHomeBarFromXP = null) {
storedBonusXP = Number(localStorage.getItem("storedBonusXP")) || storedBonusXP;
const currentXP = calculateTotalXP();
const { currentTier, nextTier } = getCurrentAndNextTier(currentXP);
const displayName = formatTimeTapUsername(playerUsername || "PLAYER");
if (homeProfileName) homeProfileName.textContent = displayName;
if (homeProfileTitle) homeProfileTitle.textContent = currentTier.name;
const targetPct = computeSegmentPercent(currentXP);
if (homeXpRank) homeXpRank.textContent = currentTier.name;
if (homeXpNextLevel) {
homeXpNextLevel.textContent = nextTier ? nextTier.name : "MAX";
}
if (homeXpNums) {
homeXpNums.textContent = nextTier
? formatProgress(currentXP, nextTier.xpRequired) + " XP"
: fmtNum(currentXP) + " XP (MAX)";
}
if (homeXpFill) {
if (animateHomeBarFromXP !== null && animateHomeBarFromXP < currentXP) {
const startPct = computeSegmentPercent(animateHomeBarFromXP);
homeXpFill.style.transition = "none";
homeXpFill.style.width = startPct.toFixed(1) + "%";
void homeXpFill.offsetWidth;
homeXpFill.classList.add("xp-boosting");
homeXpFill.style.transition = "width 1.15s cubic-bezier(0.22, 1, 0.36, 1)";
homeXpFill.style.width = targetPct.toFixed(1) + "%";
setTimeout(() => homeXpFill.classList.remove("xp-boosting"), 1300);
} else {
homeXpFill.style.width = targetPct.toFixed(1) + "%";
}
}
const recordEl = document.getElementById("record");
const bestComboEl = document.getElementById("bestComboHome");
if (recordEl) recordEl.textContent = fmtNum(record);
if (bestComboEl) bestComboEl.textContent = fmtNum(bestCombo);
if (profileModalUsername) profileModalUsername.textContent = displayName;
if (profileModalStats) {
profileModalStats.textContent = "GAMES: " + fmtNum(gamesPlayed) + " | XP: " + fmtNum(currentXP);
}
if (equippedTitleLabel) {
equippedTitleLabel.textContent = currentTier.name;
}
if (profileBestScore) profileBestScore.textContent = fmtNum(record);
if (profileBestCombo) profileBestCombo.textContent = fmtNum(bestCombo);
if (profileCurrentRank) profileCurrentRank.textContent = currentTier.name;
lastKnownXP = currentXP;
updateHomePlayButtonState();
if (window.ttProgressionEngine) {
window.ttProgressionEngine.syncLevelMilestones(currentTier.level);
window.ttProgressionEngine.applyAllCosmetics();
}
}
if (profileCornerBtn && profileModal) {
profileCornerBtn.addEventListener("click", () => {
playSynthEffect("click");
if (editUsernameBox) editUsernameBox.style.display = "none";
hideErrorBox(editUsernameErrorMsg);
refreshAllProfileAndRankUI();
profileModal.style.display = "flex";
});
}
if (closeProfileBtn && profileModal) {
closeProfileBtn.addEventListener("click", (e) => {
e.stopPropagation();
playSynthEffect("click");
if (editUsernameBox) editUsernameBox.style.display = "none";
hideErrorBox(editUsernameErrorMsg);
profileModal.style.display = "none";
});
}
if (editUsernameBtn && editUsernameBox) {
editUsernameBtn.addEventListener("click", (e) => {
e.stopPropagation();
playSynthEffect("click");
hideErrorBox(editUsernameErrorMsg);
if (newUsernameInput) newUsernameInput.value = playerUsername;
editUsernameBox.style.display = "flex";
if (window.ttProgressionEngine && window.ttProgressionEngine.attachEmojiPicker) {
let emojiBar = document.getElementById("profileEmojiInsertBar");
if (!emojiBar) {
emojiBar = document.createElement("div");
emojiBar.id = "profileEmojiInsertBar";
editUsernameBox.insertBefore(emojiBar, editUsernameBox.querySelector(".edit-username-actions"));
}
window.ttProgressionEngine.attachEmojiPicker(emojiBar, newUsernameInput);
}
if (newUsernameInput) newUsernameInput.focus();
});
}
if (cancelUsernameChangeBtn && editUsernameBox) {
cancelUsernameChangeBtn.addEventListener("click", () => {
playSynthEffect("click");
hideErrorBox(editUsernameErrorMsg);
editUsernameBox.style.display = "none";
});
}
if (confirmUsernameChangeBtn && newUsernameInput) {
confirmUsernameChangeBtn.addEventListener("click", async () => {
const updated = sanitizeUsernameKey(newUsernameInput.value);
if (updated.length < 2) {
showErrorBox(editUsernameErrorMsg, "USE AT LEAST 2 LETTERS/NUMBERS!");
newUsernameInput.focus();
return;
}
if (containsProfanity(updated)) {
playSynthEffect("red");
showErrorBox(editUsernameErrorMsg, "OFFENSIVE USERNAME NOT ALLOWED!");
newUsernameInput.focus();
return;
}
if (updated === playerUsername) {
editUsernameBox.style.display = "none";
return;
}
confirmUsernameChangeBtn.disabled = true;
confirmUsernameChangeBtn.textContent = "...";
const isFree = await checkUsernameAvailable(updated);
confirmUsernameChangeBtn.disabled = false;
confirmUsernameChangeBtn.textContent = "SAVE";
if (!isFree) {
playSynthEffect("red");
showErrorBox(editUsernameErrorMsg, "USERNAME ALREADY IN USE!");
newUsernameInput.focus();
return;
}
const oldName = playerUsername;
playerUsername = updated;
localStorage.setItem("timeTapUsername", playerUsername);
hideErrorBox(editUsernameErrorMsg);
playSynthEffect("gold");
if (editUsernameBox) editUsernameBox.style.display = "none";
refreshAllProfileAndRankUI();
syncPlayerToCloud(playerUsername, oldName);
});
}
function launchFireworksShow(targetContainer = fireworksContainer) {
if (!targetContainer) return;
targetContainer.innerHTML = "";
const colors = ["#fde047", "#ef4444", "#4ade80", "#38bdf8", "#c084fc", "#ffffff"];
for (let b = 0; b < 5; b++) {
setTimeout(() => {
const cx = 15 + Math.random() * 70;
const cy = 15 + Math.random() * 55;
playSynthEffect("milestone");
const frag = document.createDocumentFragment();
for (let p = 0; p < 16; p++) {
const dot = document.createElement("span");
dot.className = "fw-particle";
const col = colors[Math.floor(Math.random() * colors.length)];
const sz = (6 + Math.random() * 6).toFixed(0) + "px";
dot.style.width = sz;
dot.style.height = sz;
dot.style.background = col;
dot.style.left = cx + "%";
dot.style.top = cy + "%";
const angle = (Math.PI * 2 * p) / 16 + (Math.random() * 0.25);
const dist = 60 + Math.random() * 110;
dot.style.setProperty("--dx", (Math.cos(angle) * dist) + "px");
dot.style.setProperty("--dy", (Math.sin(angle) * dist) + "px");
frag.appendChild(dot);
setTimeout(() => { if (dot.parentNode) dot.remove(); }, 1150);
}
targetContainer.appendChild(frag);
}, b * 320);
}
}
function checkAndTriggerRankUpCelebration() {
const currentXP = calculateTotalXP();
const { currentTier } = getCurrentAndNextTier(currentXP);
if (currentTier.level > highestCelebratedLevel) {
highestCelebratedLevel = currentTier.level;
localStorage.setItem("highestCelebratedLevel", highestCelebratedLevel);
if (currentTier.level > lastHappyTimeTier) {
cgHappyTime();
lastHappyTimeTier = currentTier.level;
}
if (window.timeTapFx) {
window.timeTapFx.milestone(window.innerWidth / 2, window.innerHeight * 0.38, "LEVEL UP!", "#a8f4ff", 1.15);
}
refreshAllProfileAndRankUI();
syncPlayerToCloud(playerUsername);
if (rankUpCelebration) {
if (celebrationRankName) celebrationRankName.textContent = currentTier.name;
if (celebrationTitleUnlocked) {
celebrationTitleUnlocked.textContent = "LEVEL " + currentTier.level + " OF " + MAX_LEVEL;
}
rankUpCelebration.style.display = "flex";
playSynthEffect("newrecord");
speakEnglish("Level up! " + currentTier.name, 1.05, 1.15);
launchFireworksShow();
}
}
}
if (claimRankBtn && rankUpCelebration) {
claimRankBtn.addEventListener("click", () => {
playSynthEffect("click");
rankUpCelebration.style.display = "none";
});
}
const SPECIAL_SVGS = {
bomb: `<svg class="special-svg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 68 68" aria-hidden="true">
<defs><radialGradient id="bomb-metal" cx=".28" cy=".2" r=".82"><stop stop-color="#fff3d4"/><stop offset=".14" stop-color="#f8a46f"/><stop offset=".42" stop-color="#b93d38"/><stop offset=".76" stop-color="#4c2639"/><stop offset="1" stop-color="#171c34"/></radialGradient><linearGradient id="bomb-rim" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".36" stop-color="#b6d2e8"/><stop offset=".72" stop-color="#526d8b"/><stop offset="1" stop-color="#e4f5ff"/></linearGradient><radialGradient id="bomb-fire" cx=".5" cy=".5"><stop stop-color="#fff9b2"/><stop offset=".35" stop-color="#ffcf4f"/><stop offset="1" stop-color="#ff4d31" stop-opacity="0"/></radialGradient><filter id="bomb-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<path d="M38 17c3-8 10-10 17-8l-4 12" fill="none" stroke="url(#bomb-rim)" stroke-width="6" stroke-linecap="round"/><path d="M46 11q5-7 11-2m-5 1 4-5" fill="none" stroke="#f6b55b" stroke-width="2.4" stroke-linecap="round"/>
<circle class="fuse-spark" cx="57" cy="7" r="8" fill="url(#bomb-fire)" filter="url(#bomb-glow)"/><path d="m57 2 1.8 4 4.2 1-3.5 2.5 1 4.2-3.5-2.5-3.5 2.5 1-4.2L51 7l4.2-1z" fill="#fff5a2" filter="url(#bomb-glow)"/>
<circle cx="32" cy="40" r="24" fill="#182238" opacity=".5"/><circle cx="31" cy="38" r="23" fill="url(#bomb-metal)" stroke="url(#bomb-rim)" stroke-width="3"/>
<path d="M17 31c2-8 9-13 17-13" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".72"/><path d="M15 43q3 12 14 15" fill="none" stroke="#ffb38b" stroke-width="3" stroke-linecap="round" opacity=".48"/>
<path d="M13 30a23 23 0 0 1 35-9" fill="none" stroke="#fff" stroke-width="1.7" opacity=".6"/><path d="m31 24 2-4 2 4 4 2-4 2-2 4-2-4-4-2z" fill="#fff0b0"/>
</svg>`,
ice: `<svg class="special-svg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 68 68" aria-hidden="true">
<defs><linearGradient id="ice-crystal" x1=".15" y1=".08" x2=".82" y2=".95"><stop stop-color="#fff"/><stop offset=".25" stop-color="#c5f9ff"/><stop offset=".6" stop-color="#58d5f3"/><stop offset="1" stop-color="#2089cb"/></linearGradient><linearGradient id="ice-facet" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#8cecff" stop-opacity=".12"/></linearGradient><filter id="ice-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<path d="m34 4 8 16 18 11-13 9-8 23-8-15-16 5 4-18L5 27l20-8z" fill="#36bce5" opacity=".34" filter="url(#ice-glow)"/>
<path d="m34 4 8 18 18 9-14 11-8 23-8-16-16 5 4-18L5 27l20-7z" fill="url(#ice-crystal)" stroke="#effdff" stroke-width="2.7" stroke-linejoin="round"/>
<path d="m34 4 1 24 11 14-14-2-17 8 4-18L5 27l20-7z" fill="url(#ice-facet)" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" opacity=".9"/>
<path d="m34 4 1 24 25 3-14 11m-11-14-8 26m8-26-13-8" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
<path d="m14 18 3-5m34 8 5-4M13 51l-4 4" stroke="#fff" stroke-width="3" stroke-linecap="round" filter="url(#ice-glow)"/><circle cx="21" cy="14" r="2" fill="#fff"/><circle cx="53" cy="18" r="1.8" fill="#fff"/>
</svg>`,
clock: `<svg class="special-svg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 68 68" aria-hidden="true">
<defs><linearGradient id="clock-case" x1=".1" y1="0" x2=".85" y2="1"><stop stop-color="#fff6ba"/><stop offset=".25" stop-color="#efba50"/><stop offset=".58" stop-color="#9d622b"/><stop offset="1" stop-color="#54345e"/></linearGradient><radialGradient id="clock-glass" cx=".3" cy=".18" r=".88"><stop stop-color="#fff"/><stop offset=".16" stop-color="#f1dbff"/><stop offset=".58" stop-color="#b79bfa"/><stop offset="1" stop-color="#4c49a0"/></radialGradient><filter id="clock-glow" x="-45%" y="-45%" width="190%" height="190%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<path d="M25 7h18v9H25z" fill="url(#clock-case)" stroke="#fff4b5" stroke-width="2.5"/><path d="M27 5h14m-12-3h10" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
<circle cx="34" cy="38" r="26" fill="#403570" opacity=".5"/><circle cx="33" cy="36" r="25" fill="url(#clock-case)" stroke="#fff1b1" stroke-width="3" filter="url(#clock-glow)"/>
<circle cx="33" cy="36" r="19" fill="url(#clock-glass)" stroke="#fff" stroke-width="1.7"/><circle cx="33" cy="36" r="15.5" fill="none" stroke="#fff5c8" stroke-width="1" opacity=".78"/>
<path d="M33 21v3m0 24v3M18 36h3m24 0h3m-25-10 2 2m17 17 2 2m0-21-2 2M23 45l-2 2" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
<path d="M33 25v12l10 7" fill="none" stroke="#fff" stroke-width="3.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="33" cy="36" r="3" fill="#ffe89a" stroke="#fff" stroke-width="1.4"/>
<path d="M20 21q7-8 15-7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".72"/>
</svg>`,
gold: `<svg class="special-svg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 68 68" aria-hidden="true">
<defs><linearGradient id="gold-coin" x1=".12" y1=".05" x2=".9" y2=".95"><stop stop-color="#fffbd0"/><stop offset=".2" stop-color="#ffe773"/><stop offset=".48" stop-color="#f9b919"/><stop offset=".73" stop-color="#cf7b16"/><stop offset="1" stop-color="#fff1a1"/></linearGradient><linearGradient id="gold-face" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff4a8"/><stop offset=".5" stop-color="#ffc928"/><stop offset="1" stop-color="#e28c0e"/></linearGradient><filter id="gold-glow" x="-55%" y="-55%" width="210%" height="210%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<circle cx="34" cy="36" r="27" fill="#92520f" opacity=".56" transform="translate(1 2)"/><circle cx="33" cy="34" r="27" fill="url(#gold-coin)" stroke="#fff7bd" stroke-width="3" filter="url(#gold-glow)"/>
<circle cx="33" cy="34" r="21.5" fill="url(#gold-face)" stroke="#b8741b" stroke-width="2.5"/><circle cx="33" cy="34" r="18.2" fill="none" stroke="#fff3aa" stroke-width="1.5" stroke-dasharray="2 2"/>
<path d="m33 17 5.2 10.6 11.7 1.7-8.5 8.3 2 11.6-10.4-5.5-10.4 5.5 2-11.6-8.5-8.3 11.7-1.7z" fill="#fff2a1" stroke="#d38917" stroke-width="1.8" stroke-linejoin="round"/>
<path d="m33 21 3.8 8 8.8 1.2-6.3 6.2 1.5 8.7-7.8-4.1-7.8 4.1 1.5-8.7-6.3-6.2 8.8-1.2z" fill="#ffe46b"/>
<path d="M18 22q6-8 14-8" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".88"/>
<path class="star-glint" d="m11 12 2.2 5.1 5.2 1.9-5.2 1.8-2.2 5.2-1.8-5.2L5 19l5.2-1.9zM55 46l1.5 3.6 3.5 1.4-3.5 1.3-1.5 3.6-1.3-3.6-3.6-1.3 3.6-1.4z" fill="#fff" filter="url(#gold-glow)"/>
</svg>`
};
let soundEnabled = localStorage.getItem("soundEnabled") !== "false";
function updateAudioButton() {
if (!audioToggleBtn) return;
audioToggleBtn.textContent = soundEnabled ? "ON" : "OFF";
audioToggleBtn.classList.toggle("muted", !soundEnabled);
}
updateAudioButton();
if (audioToggleBtn) {
audioToggleBtn.addEventListener("click", () => {
soundEnabled = !soundEnabled;
localStorage.setItem("soundEnabled", soundEnabled);
updateAudioButton();
if (soundEnabled) playSynthEffect("click");
else if ("speechSynthesis" in window) window.speechSynthesis.cancel();
});
}
let musicEnabled = localStorage.getItem("musicEnabled") !== "false";
let musicToggleBtn = document.getElementById("musicToggleBtn");
if (!musicToggleBtn && settingsModal) {
const modalCard = settingsModal.querySelector(".modal-card");
if (modalCard) {
const musicRow = document.createElement("div");
musicRow.className = "setting-row";
musicRow.style.marginTop = "12px";
const musicLabel = document.createElement("span");
musicLabel.textContent = "Music";
musicToggleBtn = document.createElement("button");
musicToggleBtn.id = "musicToggleBtn";
musicToggleBtn.className = "toggle-pill-btn";
musicToggleBtn.textContent = "ON";
musicRow.appendChild(musicLabel);
musicRow.appendChild(musicToggleBtn);
modalCard.appendChild(musicRow);
}
}
function updateMusicButton() {
if (!musicToggleBtn) return;
musicToggleBtn.textContent = musicEnabled ? "ON" : "OFF";
musicToggleBtn.classList.toggle("muted", !musicEnabled);
}
updateMusicButton();
if (musicToggleBtn) {
musicToggleBtn.addEventListener("click", () => {
musicEnabled = !musicEnabled;
localStorage.setItem("musicEnabled", musicEnabled);
updateMusicButton();
playSynthEffect("click");
if (musicEnabled) startHomeSymphony();
else stopHomeSymphony();
});
}
if (settingsBtn && settingsModal) {
settingsBtn.addEventListener("click", () => {
playSynthEffect("click");
settingsModal.style.display = "flex";
});
}
if (closeSettingsBtn && settingsModal) {
closeSettingsBtn.addEventListener("click", () => {
playSynthEffect("click");
settingsModal.style.display = "none";
});
}
// --- GESTIONE PULSANTI VERDI E ROSSI + TASTI PC UNICI (1, 0, J, S, Q) + PAUSA (D) ---
const activeButtons = [];
const pcKeys = ["Digit1", "Digit0", "KeyJ", "KeyS", "KeyQ"];
const KEY_LABELS = {
Digit1: "1",
Digit0: "0",
KeyJ: "J",
KeyS: "S",
KeyQ: "Q"
};
let baseButtonDuration = isDesktop ? 1600 : 1100;
const SCORE_REWARD_MULTIPLIER = 1.35;
const DESKTOP_GREEN_PROFILES = [
    { time: 0.500, points: 1000 },
    { time: 0.450, points: 1040 },
    { time: 0.425, points: 1080 },
    { time: 0.400, points: 1120 }
];
const MOBILE_GREEN_PROFILES = [
    { time: 0.300, points: 950 },
    { time: 0.275, points: 1000 },
    { time: 0.250, points: 1050 },
    { time: 0.225, points: 1100 }
];
const MAX_TOTAL_BUTTONS = isDesktop ? 5 : 6;
const TARGET_GREEN_COUNT = 3;
const TARGET_RED_COUNT = isDesktop ? 2 : 3;
const RESPAWN_CALM_DELAY_MS = 220;
const recentSameColorCoords = { green: [], red: [] };
const vacatedSpotsByColor = { green: [], red: [] };
const SPAWN_PATTERN = new Array("green", "red", "green", "red", "green");
let spawnPatternIndex = 0;
let pendingSpawnTimers = [];
// Pulsante HOW TO PLAY: apre il tutorial iniziale completo (visibile sempre, per riguardarlo quando vuoi)
const topRightBar = document.querySelector(".top-left-cluster") || document.querySelector(".right-top-stack") || menu;
if (topRightBar && !document.getElementById("pcControlsBtn")) {
const controlsBtn = document.createElement("button");
controlsBtn.id = "pcControlsBtn";
controlsBtn.type = "button";
controlsBtn.className = "pc-controls-legend-btn";
controlsBtn.textContent = "HOW TO PLAY";
controlsBtn.setAttribute("aria-label", "How to play");
controlsBtn.title = "HOW TO PLAY";
if (topRightBar.classList.contains("top-left-cluster")) topRightBar.appendChild(controlsBtn);
else topRightBar.insertBefore(controlsBtn, topRightBar.firstChild);
controlsBtn.addEventListener("click", () => {
playSynthEffect("click");
if (typeof applyTutorialLocalization === "function") applyTutorialLocalization();
const tut = document.getElementById("tutorialOverlay");
if (tut) {
tut.style.display = "flex";
playSynthEffect("milestone");
}
});
}
 function clearPendingSpawns() {
        while (pendingSpawnTimers.length > 0) {
            clearTimeout(pendingSpawnTimers.pop());
        }
    }

    function scheduleCalmSpawn(delayMs = RESPAWN_CALM_DELAY_MS) {
        if (!running || isPaused) return;
        if (activeButtons.length + pendingSpawnTimers.length >= MAX_TOTAL_BUTTONS) return;
        const tid = setTimeout(() => {
            const idx = pendingSpawnTimers.indexOf(tid);
            if (idx > -1) pendingSpawnTimers.splice(idx, 1);
            if (!running || isPaused) return;
            if (activeButtons.length < MAX_TOTAL_BUTTONS) {
                createButton(getNextBalancedCategory());
            }
        }, delayMs);
        pendingSpawnTimers.push(tid);
    }

    function getNextBalancedCategory() {
        let greenSlots = 0;
        let redSlots = 0;
        for (let i = 0; i < activeButtons.length; i++) {
            const act = activeButtons[i].dataset.action;
            if (act === "green" || act === "gold" || act === "ice" || act === "clock") {
                greenSlots++;
            } else {
                redSlots++;
            }
        }
        if (greenSlots >= TARGET_GREEN_COUNT) return "red";
        if (redSlots >= TARGET_RED_COUNT) return "green";
        const nextCat = SPAWN_PATTERN[spawnPatternIndex % SPAWN_PATTERN.length];
        spawnPatternIndex++;
        return nextCat;
    }

    let audioCtx = null;
    let audioOutputNode = null;
    function ensureAudioContext() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            if (!audioCtx) {
                audioCtx = new AudioCtx();
                try {
                    audioOutputNode = audioCtx.createDynamicsCompressor();
                    audioOutputNode.threshold.setValueAtTime(-10, audioCtx.currentTime);
                    audioOutputNode.knee.setValueAtTime(18, audioCtx.currentTime);
                    audioOutputNode.ratio.setValueAtTime(10, audioCtx.currentTime);
                    audioOutputNode.attack.setValueAtTime(0.003, audioCtx.currentTime);
                    audioOutputNode.release.setValueAtTime(0.18, audioCtx.currentTime);
                    audioOutputNode.connect(audioCtx.destination);
                } catch (e) {
                    audioOutputNode = audioCtx.destination;
                }
            }
            if (audioCtx.state === "suspended" && !cgAudioMutedByAd && !cgAudioMutedBySdk && !cgAudioMutedByFocus && !cgAudioPausedByGame && !document.hidden) {
                audioCtx.resume();
            }
            return audioCtx;
        } catch (e) {
            return null;
        }
    }

    function initAudio() {
        const ctx = ensureAudioContext();
        if (!ctx) return;
        try {
            const buffer = ctx.createBuffer(1, 1, 22050);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(audioOutputNode || ctx.destination);
            source.start(0);
        } catch (e) {}
    }

    let symphonyInterval = null;
    let symphonyStep = 0;
    function playSymphonyNote(freq, duration, startTime, vol, waveType = "triangle") {
        if (!audioCtx || !musicEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || document.hidden || !freq) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = waveType;
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(vol, startTime + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
        osc.connect(gain);
        gain.connect(audioOutputNode || audioCtx.destination);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
    }

    function startHomeSymphony() {
        if (!musicEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || symphonyInterval) return;
        if (document.hidden) return;
        if (menu && menu.style.display === "none") return;
        const ctx = ensureAudioContext();
        if (!ctx) return;
        const melody = [
            523.25, 659.25, 783.99, 1046.50, 987.77, 783.99, 659.25, 0,
            587.33, 698.46, 880.00, 987.77, 783.99, 0, 659.25, 0,
            523.25, 659.25, 783.99, 1046.50, 1174.66, 1046.50, 880.00, 698.46,
            783.99, 659.25, 587.33, 493.88, 523.25, 0, 523.25, 0
        ];
        const harmony = [
            261.63, 329.63, 392.00, 329.63, 293.66, 392.00, 493.88, 392.00,
            349.23, 440.00, 523.25, 440.00, 392.00, 493.88, 587.33, 493.88,
            261.63, 329.63, 392.00, 329.63, 349.23, 440.00, 523.25, 440.00,
            392.00, 329.63, 293.66, 246.94, 261.63, 196.00, 261.63, 0
        ];
        const bass = [
            130.81, 0, 196.00, 0, 146.83, 0, 196.00, 0,
            174.61, 0, 130.81, 0, 196.00, 0, 146.83, 0,
            130.81, 0, 196.00, 0, 174.61, 0, 220.00, 0,
            196.00, 0, 196.00, 0, 130.81, 0, 130.81, 0
        ];
        symphonyStep = 0;
        const STEP_MS = 230;
        symphonyInterval = setInterval(() => {
            if (document.hidden || !musicEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || (menu && menu.style.display === "none")) {
                stopHomeSymphony();
                return;
            }
            if (!audioCtx || audioCtx.state !== "running") return;
            const now = audioCtx.currentTime;
            const i = symphonyStep % melody.length;
            symphonyStep++;
            if (melody[i] > 0) {
                playSymphonyNote(melody[i], 0.24, now, 0.13, "triangle");
                playSymphonyNote(melody[i] * 2, 0.18, now, 0.03, "sine");
            }
            if (harmony[i] > 0) {
                playSymphonyNote(harmony[i], 0.21, now, 0.055, "sine");
            }
            if (bass[i] > 0) {
                playSymphonyNote(bass[i], 0.34, now, 0.12, "sine");
            }
        }, STEP_MS);
    }

    function stopHomeSymphony() {
        if (symphonyInterval) {
            clearInterval(symphonyInterval);
            symphonyInterval = null;
        }
    }

    let firstInteractionHandled = false;
    function handleFirstInteraction() {
        if (firstInteractionHandled) return;
        firstInteractionHandled = true;
        initAudio();
        startHomeSymphony();
    }
    document.addEventListener("pointerdown", handleFirstInteraction, { once: true, capture: true });
    document.addEventListener("touchstart", handleFirstInteraction, { once: true, capture: true, passive: true });

    const touchButtonActivationTimes = new WeakMap();
    let touchUiSuppressUntil = 0;
    let lastTouchActivatedButton = null;
    function getTouchButtonTarget(event) {
        const target = event.target;
        return target instanceof Element ? target.closest("button") : null;
    }
    function activateTouchUiButton(button) {
        if (!button || button.disabled || button.classList.contains("button-circle")) return;
        const activatedAt = performance.now();
        touchButtonActivationTimes.set(button, activatedAt);
        lastTouchActivatedButton = button;
        button.click();
        touchUiSuppressUntil = performance.now() + 320;
        setTimeout(() => {
            if (touchButtonActivationTimes.get(button) === activatedAt) {
                touchButtonActivationTimes.delete(button);
            }
        }, 1200);
    }
    document.addEventListener("pointerdown", (event) => {
        if (event.pointerType !== "touch") return;
        const button = getTouchButtonTarget(event);
        if (!button || button === pauseBtn || button.disabled || button.classList.contains("button-circle")) return;
        if (event.cancelable) event.preventDefault();
        activateTouchUiButton(button);
    }, true);
    if (!("PointerEvent" in window)) {
        document.addEventListener("touchstart", (event) => {
            const button = getTouchButtonTarget(event);
            if (!button || button === pauseBtn || button.disabled || button.classList.contains("button-circle")) return;
            if (event.cancelable) event.preventDefault();
            activateTouchUiButton(button);
        }, { capture: true, passive: false });
    }
    document.addEventListener("click", (event) => {
        if (event.detail === 0) return;
        if (performance.now() < touchUiSuppressUntil) {
            const suppressTargetBtn = getTouchButtonTarget(event);
            if (suppressTargetBtn !== lastTouchActivatedButton) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
        }
        const button = getTouchButtonTarget(event);
        if (!button || button.classList.contains("button-circle")) return;
        const activatedAt = touchButtonActivationTimes.get(button);
        if (activatedAt === undefined || performance.now() - activatedAt > 1200) return;
        touchButtonActivationTimes.delete(button);
        event.preventDefault();
        event.stopImmediatePropagation();
    }, true);

    function playTone(freq, endFreq, type, startTime, duration, vol) {
        if (!audioCtx || !soundEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || document.hidden) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);
        if (endFreq !== null) {
            osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
        }
        gain.gain.setValueAtTime(Math.min(0.82, vol * 1.15), startTime);
        gain.gain.exponentialRampToValueAtTime(0.008, startTime + duration);
        osc.connect(gain);
        gain.connect(audioOutputNode || audioCtx.destination);
        osc.start(startTime);
        osc.stop(startTime + duration);
    }

    let audioNoiseBuffer = null;
    function playNoiseEnvelope(startTime, duration, volume, cutoff, endCutoff = cutoff) {
        if (!audioCtx) return;
        if (!audioNoiseBuffer) {
            const length = Math.ceil(audioCtx.sampleRate * 0.24);
            audioNoiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
            const samples = audioNoiseBuffer.getChannelData(0);
            for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        const source = audioCtx.createBufferSource();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();
        source.buffer = audioNoiseBuffer;
        source.loop = true;
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(cutoff, startTime);
        if (endCutoff !== cutoff) filter.frequency.exponentialRampToValueAtTime(endCutoff, startTime + duration);
        filter.Q.setValueAtTime(0.55, startTime);
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.008, duration * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(audioOutputNode || audioCtx.destination);
        source.start(startTime);
        source.stop(startTime + duration + 0.005);
    }

    function playUiTap(startTime) {
        const filter = audioCtx.createBiquadFilter();
        const output = audioCtx.createGain();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1850, startTime);
        filter.frequency.exponentialRampToValueAtTime(1450, startTime + 0.055);
        filter.Q.setValueAtTime(0.65, startTime);
        output.gain.setValueAtTime(0.72, startTime);
        filter.connect(output);
        output.connect(audioOutputNode || audioCtx.destination);
        [[420, "triangle", 0, 0.18], [630, "sine", 0.006, 0.055]].forEach(([frequency, wave, delay, volume]) => {
            const noteStart = startTime + delay;
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = wave;
            osc.frequency.setValueAtTime(frequency, noteStart);
            osc.frequency.exponentialRampToValueAtTime(frequency * 0.91, noteStart + 0.05);
            gain.gain.setValueAtTime(0.0001, noteStart);
            gain.gain.linearRampToValueAtTime(volume, noteStart + 0.004);
            gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.052);
            osc.connect(gain);
            gain.connect(filter);
            osc.start(noteStart);
            osc.stop(noteStart + 0.057);
        });
    }

    function playFeverRushBeat() {
        if (!soundEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || document.hidden) return;
        initAudio();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const leadMelody = [440, 523.25, 659.25, 880, 783.99, 659.25, 587.33, 659.25];
        const bassLine = [110, 110, 130.81, 130.81, 146.83, 146.83, 164.81, 164.81];
        const idx = feverNoteStep % leadMelody.length;
        feverNoteStep++;
        playTone(leadMelody[idx], leadMelody[idx] * 1.02, "triangle", now, 0.14, 0.24);
        playTone(bassLine[idx], null, "sine", now, 0.15, 0.28);
    }

    let delegatedUiClick = null;
    let delegatedUiClickAt = 0;
    function playSynthEffect(type, fromUiDelegation = false, pitchMultiplier = 1) {
        if (type === "click" && !fromUiDelegation && delegatedUiClick && performance.now() - delegatedUiClickAt < 100) {
            delegatedUiClick = null;
            return;
        }
        if (!soundEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || document.hidden) return;
        initAudio();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        if (type === "green") {
            const step = Math.min(comboCount * 7, 280);
            playTone(340 + step, 720 + step, "sine", now, 0.11, 0.5);
            playTone(190 + step * 0.22, 105, "triangle", now, 0.13, 0.32);
            playTone(760 + step * 0.35, null, "sine", now + 0.012, 0.065, 0.13);
            playTone(1520 + step * 0.6, 2280 + step * 0.6, "sine", now + 0.02, 0.09, 0.12);
            playTone(3040 + step * 0.4, null, "sine", now + 0.035, 0.05, 0.05);
        } else if (type === "red") {
            playTone(190, 75, "sawtooth", now, 0.22, 0.45);
        } else if (type === "gold") {
            [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
                playTone(f, null, "sine", now + i * 0.035, 0.18, 0.3);
            });
        } else if (type === "ice") {
            [659.25, 880, 1174.66, 1567.98].forEach((f, i) => {
                playTone(f, f * 1.015, "sine", now + i * 0.035, 0.17, 0.24);
            });
        } else if (type === "clock") {
            for (let i = 0; i < 5; i++) playTone(520 + i * 28, null, "sine", now + i * 0.065, 0.035, 0.11);
            playTone(880, 1174.66, "sine", now + 0.34, 0.26, 0.24);
            playTone(659.25, null, "triangle", now + 0.36, 0.22, 0.11);
        } else if (type === "bomb" || type === "explosion180") {
            playTone(62, 28, "sine", now, 0.48, 0.58);
            playTone(142, 48, "triangle", now, 0.34, 0.32);
            playNoiseEnvelope(now, 0.26, 0.16, 360, 95);
            playTone(392, 196, "sine", now + 0.04, 0.24, 0.2);
        } else if (type === "xpclaim") {
            const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0];
            notes.forEach((f, i) => {
                playTone(f, f * 1.03, "sine", now + i * 0.055, 0.18, 0.42);
            });
        } else if (type === "epic") {
            [392, 493.88, 587.33, 783.99].forEach((f) => {
                playTone(f, null, "triangle", now, 0.3, 0.32);
            });
        } else if (type === "milestone") {
            const rise = 1 + Math.min(0.35, Math.floor(comboCount / 5) * 0.07);
            [440, 587.33, 783.99, 987.77].forEach((f, i) => {
                playTone(f * rise, null, "sine", now + i * 0.05, 0.17, 0.25);
            });
        } else if (type === "surge") {
            const surgeBase = 523.25 * (1 + Math.min(0.5, comboCount / 200));
            [1, 1.25, 1.5, 2, 2.5].forEach((m, i) => {
                playTone(surgeBase * m, surgeBase * m * 1.02, "sine", now + i * 0.045, 0.16, 0.26);
                playTone(surgeBase * m * 2, null, "triangle", now + i * 0.045 + 0.02, 0.1, 0.07);
            });
            playNoiseEnvelope(now + 0.08, 0.32, 0.05, 5200, 8800);
        } else if (type === "newrecord") {
            [440, 554.37, 659.25, 880, 659.25, 880].forEach((f, i) => {
                playTone(f, null, "triangle", now + i * 0.085, 0.22, 0.38);
            });
        } else if (type === "tick") {
            playTone(620, null, "sine", now, 0.045, 0.2);
        } else if (type === "click") {
            playUiTap(now);
        } else if (type === "ambient-tap") {
            const pitch = 0.92 + Math.random() * 0.16;
            playTone(680 * pitch, 980 * pitch, "sine", now, 0.12, 0.16);
            playTone(1020 * pitch, 1360 * pitch, "sine", now + 0.012, 0.15, 0.08);
        } else if (type === "equip") {
            [523.25, 659.25, 783.99].forEach((frequency, index) => {
                playTone(frequency, frequency * 1.025, "triangle", now + index * 0.045, 0.17, 0.26);
            });
            playTone(1046.5, null, "sine", now + 0.08, 0.2, 0.14);
        } else if (type === "leaderboard") {
            [587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
                playTone(f, null, "triangle", now + i * 0.055, 0.16, 0.34);
            });
        } else if (type === "chest") {
            for (let i = 0; i < 6; i++) {
                const at = now + i * 0.095;
                playNoiseEnvelope(at, 0.065, 0.08 + i * 0.012, 1450 + i * 90, 900 + i * 55);
                playTone(86 + i * 13, 72 + i * 12, "triangle", at, 0.075, 0.14);
            }
        } else if (type.startsWith("chest-")) {
            const chestNotes = {
                "chest-common": [392, 523.25],
                "chest-rare": [440, 587.33, 783.99],
                "chest-epic": [523.25, 659.25, 783.99, 1046.5],
                "chest-legendary": [587.33, 783.99, 987.77, 1174.66, 1567.98]
            }[type] || [392, 523.25];
            chestNotes.forEach((frequency, index) => {
                playTone(frequency, frequency * 1.02, "triangle", now + index * 0.045, 0.2, 0.26);
            });
        } else if (type === "whoosh") {
            playNoiseEnvelope(now, 0.16, 0.07, 1450, 420);
            playTone(720, 310, "sine", now, 0.15, 0.12);
        } else if (type === "miss" || type === "error") {
            playNoiseEnvelope(now, 0.048, 0.045, 720, 360);
            playTone(245, 155, "triangle", now, 0.09, 0.12);
        } else if (type === "fever") {
            [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((frequency, index) => {
                playTone(frequency, frequency * 1.03, "triangle", now + index * 0.055, 0.3, 0.34);
            });
            playTone(130.81, 65.4, "sine", now, 0.42, 0.28);
        } else if (type === "beep") {
            playTone(392 * pitchMultiplier, 440 * pitchMultiplier, "triangle", now, 0.12, 0.38);
            playTone(784 * pitchMultiplier, null, "sine", now + 0.012, 0.14, 0.18);
        } else if (type === "go") {
            playTone(523.25 * pitchMultiplier, 1046.5 * pitchMultiplier, "triangle", now, 0.25, 0.48);
            playTone(659.25 * pitchMultiplier, null, "sine", now + 0.025, 0.28, 0.34);
            playTone(130.81, 65.4, "sine", now, 0.32, 0.28);
            playNoiseEnvelope(now, 0.09, 0.045, 1700, 620);
        } else if (type === "bang") {
            playNoiseEnvelope(now, 0.14, 0.5, 5200, 700);
            playTone(160, 42, "square", now, 0.16, 0.4);
            playTone(90, 30, "sine", now, 0.3, 0.5);
            playNoiseEnvelope(now + 0.05, 0.4, 0.2, 900, 160);
        } else if (type === "swish") {
            playNoiseEnvelope(now, 0.3, 0.22, 2600, 500);
            playTone(740, 980, "sine", now + 0.12, 0.1, 0.2);
            playTone(988, 1319, "sine", now + 0.2, 0.14, 0.24);
            playTone(196, null, "triangle", now, 0.2, 0.18);
        } else if (type === "gameover") {
            playTone(293.66, null, "sawtooth", now, 0.24, 0.28);
            playTone(277.18, null, "sawtooth", now + 0.26, 0.24, 0.28);
            playTone(261.63, null, "sawtooth", now + 0.52, 0.24, 0.28);
            playTone(246.94, 190, "sawtooth", now + 0.78, 0.7, 0.28);
        }
    }

    document.addEventListener("click", (event) => {
        const target = event.target instanceof Element ? event.target.closest("button") : null;
        if (!target || target.disabled || target.classList.contains("button-circle")) return;
        if (target.classList.contains("locked-action-btn")) return;
        if (!soundEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || cgAudioMutedByFocus || cgAudioPausedByGame || document.hidden) return;
        delegatedUiClick = target;
        delegatedUiClickAt = performance.now();
        playSynthEffect("click", true);
        setTimeout(() => {
            if (delegatedUiClick === target) delegatedUiClick = null;
        }, 0);
    }, true);

    function spawnFloatingText(x, y, text, color) {
        if (window.timeTapFx && window.timeTapFx.text(x, y, text, color)) return;
        const el = document.createElement("div");
        el.className = "floating-text";
        el.textContent = text;
el.style.left = x + "px";
el.style.top = y + "px";
el.style.color = color;
game.appendChild(el);
setTimeout(() => { if (el.parentNode) el.remove(); }, 540);
}
function spawnTapRipple(x, y, color) {
const ripple = document.createElement("div");
ripple.className = "tap-ripple";
ripple.style.left = x + "px";
ripple.style.top = y + "px";
ripple.style.borderColor = color;
game.appendChild(ripple);
setTimeout(() => { if (ripple.parentNode) ripple.remove(); }, 420);
}
function triggerWorldFlash(color, intensity) {
const flash = document.createElement("div");
flash.className = "world-impact-flash";
flash.style.setProperty("--flash-color", color);
flash.style.setProperty("--flash-opacity", String(intensity || 0.32));
document.body.appendChild(flash);
setTimeout(() => { if (flash.parentNode) flash.remove(); }, 360);
}
function spawnImpactBurst(x, y, color, count, power) {
if (window.timeTapFx) window.timeTapFx.burst(x, y, color, count || 20, power || 1);
const burst = document.createElement("div");
burst.className = "impact-burst";
burst.style.left = x + "px";
burst.style.top = y + "px";
burst.style.setProperty("--impact-color", color);
const strength = power || 1;
const ringCount = 2;
for (let i = 0; i < ringCount; i++) {
const ring = document.createElement("span");
ring.className = "impact-ring";
ring.style.setProperty("--ring-delay", (i * 65) + "ms");
ring.style.setProperty("--ring-size", (70 + i * 48) * strength + "px");
burst.appendChild(ring);
}
const particleCount = Math.min(42, count || 20, Math.max(0, 80 - activeDomImpactShards));
const colors = [color, "#fff8d5", "#fff", "#79e6ff"];
for (let i = 0; i < particleCount; i++) {
activeDomImpactShards++;
const shard = document.createElement("span");
shard.className = "impact-shard";
const angle = Math.PI * 2 * i / particleCount + Math.random() * 0.24;
const distance = (42 + Math.random() * 90) * strength;
const colorIndex = Math.floor(Math.random() * colors.length);
shard.style.setProperty("--dx", (Math.cos(angle) * distance) + "px");
shard.style.setProperty("--dy", (Math.sin(angle) * distance - 12) + "px");
shard.style.setProperty("--gravity", (28 + Math.random() * 78) * strength + "px");
shard.style.setProperty("--spin", (Math.random() * 820 - 410) + "deg");
shard.style.setProperty("--shard-color", colors[colorIndex]);
shard.style.setProperty("--shard-size", (3 + Math.random() * 6) + "px");
shard.style.setProperty("--shard-duration", (570 + Math.random() * 320) + "ms");
shard.style.setProperty("--shard-delay", (Math.random() * 90) + "ms");
burst.appendChild(shard);
setTimeout(() => { activeDomImpactShards = Math.max(0, activeDomImpactShards - 1); }, 1000);
}
document.body.appendChild(burst);
if (window.timeTapShockwave) window.timeTapShockwave(x, y, color === "#ff5b36" ? 12 : 46, strength);
setTimeout(() => { if (burst.parentNode) burst.remove(); }, 1050);
}
let activeDomImpactShards = 0;
function triggerScreenShake(strength = 2.2) {
if (screenShakeFrame) cancelAnimationFrame(screenShakeFrame);
if (screenShakeCleanup) screenShakeCleanup();

let target = null;
let counterTargets = [];
let originalTranslations = new Map();
const startedAt = performance.now();

function restoreTranslations() {
for (const [element, value] of originalTranslations) {
if (value) element.style.setProperty("translate", value);
else element.style.removeProperty("translate");
}
originalTranslations.clear();
screenShakeFrame = 0;
screenShakeCleanup = null;
}

screenShakeCleanup = restoreTranslations;

function animateShake(timestamp) {
if (!target) {
const gameIsVisible = game && getComputedStyle(game).display !== "none";
const gameOverIsVisible = gameOverScreen && getComputedStyle(gameOverScreen).display !== "none";
const rankUpIsVisible = rankUpCelebration && getComputedStyle(rankUpCelebration).display !== "none";
target = gameIsVisible
? game
: (gameOverIsVisible
? gameOverScreen.querySelector(".gameover-panel") || gameOverScreen
: (rankUpIsVisible
? rankUpCelebration.querySelector(".celebration-card") || rankUpCelebration
: game));
if (!target) {
restoreTranslations();
return;
}
counterTargets = target === game
? [game.querySelector(".hud-top"), game.querySelector("#pauseBtn"), game.querySelector(".timer-wrapper")].filter(Boolean)
: [];
for (const element of [target].concat(counterTargets)) {
originalTranslations.set(element, element.style.getPropertyValue("translate"));
}
}

const progress = Math.min(1, (timestamp - startedAt) / 220);
const envelope = 1 - progress;
const x = Math.sin(progress * Math.PI * 10) * strength * envelope;
const y = Math.cos(progress * Math.PI * 8) * strength * 0.3 * envelope;
target.style.setProperty("translate", x.toFixed(2) + "px " + y.toFixed(2) + "px");
for (const element of counterTargets) {
element.style.setProperty("translate", (-x).toFixed(2) + "px " + (-y).toFixed(2) + "px");
}

if (progress < 1) screenShakeFrame = requestAnimationFrame(animateShake);
else restoreTranslations();
}

screenShakeFrame = requestAnimationFrame(animateShake);
}
function triggerMaxCapFeedback() {
if (navigator.vibrate) {
try { navigator.vibrate(35); } catch (e) {}
}
if (timerCircle) {
timerCircle.classList.remove("timer-max-cap");
requestAnimationFrame(() => {
if (running) timerCircle.classList.add("timer-max-cap");
});
}
}
function savePausedGameState() {
const savedButtons = activeButtons.map(btn => ({
action: btn.dataset.action,
key: btn.dataset.key,
value: btn.dataset.value || "",
points: btn.dataset.points || "",
left: parseFloat(btn.style.left) || 0,
top: parseFloat(btn.style.top) || 0,
remainingMs: Math.max(250, Number(btn.dataset.remainingMs) || baseButtonDuration),
totalMs: Number(btn.dataset.totalMs) || baseButtonDuration
}));
const payload = {
time, score, comboCount, maxComboRun, doubleBonus,
doubleBonusRemainingMs, isFrozen, freezeRemainingMs,
isSlowMo, slowMoRemainingMs, overdriveRemainingMs,
secondChanceUsed, pauseCooldownUntil, ostrichTotemActive: ostrichTotemActiveRun,
buttons: savedButtons
};
localStorage.setItem(PAUSE_STATE_KEY, JSON.stringify(payload));
}
function clearSavedPausedState() {
localStorage.removeItem(PAUSE_STATE_KEY);
updateHomePlayButtonState();
}
function updatePauseButtonUI() {
if (!pauseBtn) return;
const cooldownRemainingMs = Math.max(0, pauseCooldownUntil - Date.now());
if (cooldownRemainingMs > 0) {
pauseBtn.disabled = true;
pauseBtn.classList.add("on-cooldown");
pauseBtn.textContent = String(Math.ceil(cooldownRemainingMs / 1000));
pauseBtn.setAttribute("aria-label", localizedUiText("Pausa disponibile tra " + Math.ceil(cooldownRemainingMs / 1000) + " secondi", "Pause available in " + Math.ceil(cooldownRemainingMs / 1000) + " seconds"));
} else {
pauseCooldownUntil = 0;
pauseBtn.disabled = false;
pauseBtn.classList.remove("on-cooldown");
pauseBtn.textContent = "II";
pauseBtn.setAttribute("aria-label", localizedUiText("Pausa", "Pause"));
}
}
function pauseGame(automaticFocusPause = false) {
updatePauseButtonUI();
if (!running || isPaused || isResumingCountdown) return;
if (!automaticFocusPause && pauseCooldownUntil > Date.now()) return;
isPaused = true;
cgAudioPausedByGame = true;
cgApplyAudioPolicy();
cgGameplayStop();
clearInterval(gameLoopInterval);
gameLoopInterval = null;
clearPendingSpawns();
savePausedGameState();
activeButtons.forEach(b => { b.style.visibility = "hidden"; });
if (pauseOverlay) pauseOverlay.style.display = "flex";
}
function clearCountdownTimeouts() {
while (countdownTimeouts.length > 0) {
clearTimeout(countdownTimeouts.pop());
}
}
function scheduleCountdownTimeout(callback, delay) {
const timeoutId = setTimeout(() => {
const index = countdownTimeouts.indexOf(timeoutId);
if (index >= 0) countdownTimeouts.splice(index, 1);
callback();
}, delay);
countdownTimeouts.push(timeoutId);
return timeoutId;
}
function runResumeCountdown(onComplete) {
if (isResumingCountdown) return;
clearCountdownTimeouts();
isResumingCountdown = true;
initAudio();
stopHomeSymphony();
if (pauseOverlay) pauseOverlay.style.display = "none";
if (menu) menu.style.display = "none";
if (game) game.style.display = "block";
if (pauseBtn) pauseBtn.disabled = true;
countdown.style.display = "block";
triggerCountdownStep("3", "beep", "Three!", 1.0);
scheduleCountdownTimeout(() => triggerCountdownStep("2", "beep", "Two!", 1.05), 1000);
scheduleCountdownTimeout(() => triggerCountdownStep("1", "beep", "One!", 1.1), 2000);
scheduleCountdownTimeout(() => triggerCountdownStep("GO!", "go", "Go", 1.15), 3000);
scheduleCountdownTimeout(() => {
countdown.style.display = "none"; hideAccessoryOverlay();
pauseCooldownUntil = Date.now() + PAUSE_COOLDOWN_MS;
updatePauseButtonUI();
isResumingCountdown = false;
onComplete();
}, 4000);
}
function resumeGame() {
if (!isPaused || isResumingCountdown) return;
runResumeCountdown(() => {
isPaused = false;
activeButtons.forEach(b => { b.style.visibility = "visible"; });
clearSavedPausedState();
updatePauseButtonUI();
startGame(true);
if (activeButtons.length < MAX_TOTAL_BUTTONS) {
scheduleCalmSpawn(RESPAWN_CALM_DELAY_MS);
}
});
}
function updateOstrichTotemHudBadge() {
const badge = document.getElementById("ostrichTotemBadge");
if (badge) badge.style.display = ostrichTotemActiveRun ? "flex" : "none";
}
function showOstrichTotemPrompt(onChoice) {
const modal = document.getElementById("ostrichTotemPromptModal");
if (!modal) { if (onChoice) onChoice(false); return; }
modal.style.display = "flex";
const yesBtn = document.getElementById("ostrichTotemYesBtn");
const noBtn = document.getElementById("ostrichTotemNoBtn");
const finish = (activated) => {
modal.style.display = "none";
if (yesBtn) yesBtn.onclick = null;
if (noBtn) noBtn.onclick = null;
if (onChoice) onChoice(activated);
};
if (yesBtn) yesBtn.onclick = () => { playSynthEffect("click"); finish(true); };
if (noBtn) noBtn.onclick = () => { playSynthEffect("click"); finish(false); };
}
function triggerOstrichTotemRevive() {
const overlay = document.getElementById("ostrichTotemReviveOverlay");
clearPendingSpawns();
while (activeButtons.length > 0) {
const b = activeButtons.shift();
if (b && b.parentNode) b.remove();
}
isFrozen = false;
isSlowMo = false;
doubleBonus = false;
overdriveRemainingMs = 0;
time = baseTime;
lastDisplayedTimeStr = "";
lastTimerVisualState = "";
if (timerCircle) timerCircle.textContent = time.toFixed(1);
updateTimerVisuals();
if (game) game.style.display = "block";
game.classList.remove("overdrive-active", "slowmo-active", "freeze-active");
timerCircle.classList.remove("timer-panic", "timer-frozen", "timer-slowmo", "timer-max-cap");
running = true;
isPaused = true;
playSynthEffect("newrecord");
playSynthEffect("gold");
playSynthEffect("surge");
triggerWorldFlash("#ffd84c", 0.4);
if (window.ttCoreBridge) window.ttCoreBridge.speak("Ostrich Totem! You're back in the game!");
if (overlay) {
overlay.classList.remove("show");
void overlay.offsetWidth;
overlay.classList.add("show");
}
setTimeout(() => {
if (overlay) overlay.classList.remove("show");
runResumeCountdown(() => {
isPaused = false;
startGame(true);
});
}, 2600);
}
function reviveRunWithInventoryToken() {
if (gameOverScreen) gameOverScreen.style.display = "none";
if (game) game.style.display = "block";
secondChanceUsed = true;
time = 3.0;
isFrozen = false;
isSlowMo = false;
lastDisplayedTimeStr = "";
lastTimerVisualState = "";
if (timerCircle) timerCircle.textContent = time.toFixed(1);
updateTimerVisuals();
running = true;
isPaused = true;
runResumeCountdown(() => {
isPaused = false;
startGame(true);
});
}
function finalizeRunStatsAndShowSummary() {
const xpBeforeRun = calculateTotalXP();
const previousRecord = record;
const isNewBest = score > previousRecord && score > 0;
const pcMultiplier = isDesktop ? 1.25 : 1.0;
let comboBonusPct = 0;
if (maxComboRun > 200) comboBonusPct = 20;
else if (maxComboRun > 100) comboBonusPct = 10;
gamesPlayed++;
cgGamesPlayedCounter++;
totalScoreAccumulated += score;
if (isNewBest) {
record = score;
localStorage.setItem("record", record);
cgHappyTime();
if (window.timeTapFx) {
window.timeTapFx.milestone(window.innerWidth / 2, window.innerHeight * 0.38, "NEW RECORD!", "#fde047", 1.3);
}
}
const baseRunXP = 600 + Math.floor(score * 0.03) + (isNewBest ? 450 : 0);
const withPcXP = Math.floor(baseRunXP * pcMultiplier);
const comboBonusXP = Math.floor(withPcXP * (comboBonusPct / 100));
const finalRunXP = withPcXP + comboBonusXP;
const naturalFormulaDiff = Math.max(0, calculateTotalXP() - xpBeforeRun);
const extraToStore = Math.max(0, finalRunXP - Math.max(0, naturalFormulaDiff));
storedBonusXP += extraToStore;
localStorage.setItem("gamesPlayed", gamesPlayed);
localStorage.setItem("totalScoreAccumulated", totalScoreAccumulated);
localStorage.setItem("storedBonusXP", storedBonusXP);
if (maxComboRun > bestCombo) {
bestCombo = maxComboRun;
localStorage.setItem("bestCombo", bestCombo);
}
const xpAfterRun = calculateTotalXP();
const earnedXP = Math.max(0, xpAfterRun - xpBeforeRun);
lastRunBaseEarnedXP = earnedXP;
runXpBoostApplied = false;
if (xpEarnedBadge) {
const comboLabel = comboBonusPct > 0 ? " + " + comboBonusPct + "% COMBO" : "";
xpEarnedBadge.textContent = "+" + fmtNum(earnedXP) + " XP" + pcXPBonusBadgeLabel + comboLabel;
}
const { currentTier: tierAfter, nextTier: nextAfter } = getCurrentAndNextTier(xpAfterRun);
if (tierAfter.level > lastHappyTimeTier) {
cgHappyTime();
lastHappyTimeTier = tierAfter.level;
if (window.timeTapFx) {
window.timeTapFx.milestone(window.innerWidth / 2, window.innerHeight * 0.38, "LEVEL UP!", "#a8f4ff", 1.15);
}
}
if (goRankFrom) goRankFrom.textContent = tierAfter.name;
if (goRankTo) goRankTo.textContent = nextAfter ? nextAfter.name : "MAX";
if (goXpProgressText) {
goXpProgressText.textContent = nextAfter
? formatProgress(xpAfterRun, nextAfter.xpRequired) + " XP"
: fmtNum(xpAfterRun) + " XP";
}
if (menu) menu.style.display = "none";
if (autoStartNewRunAfterSummary) {
pendingResultsAfterPrompt = true;
if (gameOverScreen) gameOverScreen.style.display = "none";
} else if (gameOverScreen) {
gameOverScreen.style.display = "flex";
}
if (playAgainBtn) {
playAgainBtn.textContent = autoStartNewRunAfterSummary
? localizedUiText("NUOVA PARTITA", "NEW RUN")
: localizedUiText("GIOCA", "PLAY");
}
finalScore.textContent = fmtNum(score);
finalCombo.textContent = fmtNum(maxComboRun);
if (goXpBarFill) {
const startPct = computeSegmentPercent(xpBeforeRun);
const endPct = computeSegmentPercent(xpAfterRun);
goXpBarFill.style.transition = "none";
goXpBarFill.style.width = startPct.toFixed(1) + "%";
requestAnimationFrame(() => {
goXpBarFill.style.transition = "width 1.15s cubic-bezier(0.22, 1, 0.36, 1)";
goXpBarFill.style.width = endPct.toFixed(1) + "%";
});
}
if (isNewBest) {
newRecordMessage.style.display = "block";
isAnimatingRecord = true;
playSynthEffect("newrecord");
speakEnglish("New record!", 1.05, 1.15);
finalRecord.textContent = "0";
animateScoreCounter(finalRecord, record, () => {
isAnimatingRecord = false;
});
} else {
newRecordMessage.style.display = "none";
playSynthEffect("gameover");
speakEnglish("Game over!", 0.95, 0.95);
finalRecord.textContent = fmtNum(record);
}
if (window.ttProgressionEngine) {
window.ttProgressionEngine.onRunEnd(score, maxComboRun, secondChanceUsed, earnedXP);
}
if (pendingResultsAfterPrompt && (!postGameItemPromptModal || postGameItemPromptModal.style.display !== "flex")) {
pendingResultsAfterPrompt = false;
if (gameOverScreen) gameOverScreen.style.display = "flex";
}
setTimeout(() => {
if (pendingResultsAfterPrompt && postGameItemPromptModal && postGameItemPromptModal.style.display !== "flex") {
pendingResultsAfterPrompt = false;
if (gameOverScreen) gameOverScreen.style.display = "flex";
}
}, 400);
refreshAllProfileAndRankUI(xpBeforeRun);
setTimeout(() => syncPlayerToCloud(playerUsername), 400);
}
function returnToHome(keepPausedRun = false) {
const xpAtEnter = lastKnownXP;
clearCountdownTimeouts();
if (keepPausedRun) savePausedGameState();
else clearSavedPausedState();
clearTimeout(messageTimeout);
specialMessage.style.display = "none";
running = false;
isPaused = false;
isResumingCountdown = false;
cgAudioPausedByGame = false;
isFrozen = false;
isSlowMo = false;
doubleBonus = false;
overdriveRemainingMs = 0;
pauseCooldownUntil = 0;
autoStartNewRunAfterSummary = false;
pendingResultsAfterPrompt = false;
ostrichTotemActiveRun = false;
pendingOstrichActivation = false;
updateOstrichTotemHudBadge();
secondChanceUsed = false;
lastDisplayedTimeStr = "";
lastTimerVisualState = "";
cgGameplayStop();
updatePauseButtonUI();
clearInterval(gameLoopInterval);
gameLoopInterval = null;
clearPendingSpawns();
while (activeButtons.length > 0) {
const b = activeButtons.shift();
if (b && b.parentNode) b.remove();
}
if (pauseOverlay) pauseOverlay.style.display = "none";
if (gameOverScreen) gameOverScreen.style.display = "none";
if (postGameItemPromptModal) postGameItemPromptModal.style.display = "none";
if (game) {
game.style.display = "none";
game.classList.remove("overdrive-active", "slowmo-active", "freeze-active");
}
if (countdown) { countdown.style.display = "none"; hideAccessoryOverlay(); }
showHomeMenu();
cgApplyAudioPolicy();
time = baseTime;
score = 0;
comboCount = 0;
maxComboRun = 0;
normalSpawnsSinceLastSpecial = 8;
if (timerCircle) {
timerCircle.textContent = time.toFixed(1);
timerCircle.classList.remove("timer-panic", "timer-frozen", "timer-slowmo", "timer-max-cap");
}
if (scoreText) scoreText.textContent = "SCORE: 0";
if (comboText) {
comboText.textContent = "COMBO 0";
comboText.classList.remove("combo-fire");
}
refreshAllProfileAndRankUI(xpAtEnter);
checkAndTriggerRankUpCelebration();
startHomeSymphony();
}
if (pauseBtn) {
let lastPausePressAt = 0;
const handlePausePress = (event) => {
event.preventDefault();
event.stopPropagation();
event.stopImmediatePropagation();
const now = Date.now();
if (now - lastPausePressAt < 300) return;
lastPausePressAt = now;
if (pauseBtn.disabled) return;
if (event.type !== "click") {
touchUiSuppressUntil = performance.now() + 320;
lastTouchActivatedButton = pauseBtn;
}
playSynthEffect("click");
pauseGame();
};
pauseBtn.addEventListener("pointerdown", (event) => {
if (event.pointerType === "touch") handlePausePress(event);
}, { passive: false });
if (!("PointerEvent" in window)) {
pauseBtn.addEventListener("touchstart", handlePausePress, { passive: false });
}
pauseBtn.addEventListener("click", handlePausePress);
}
if (game) {
game.addEventListener("pointerdown", (event) => {
const target = event.target;
if (!(target instanceof Element) || !running || isPaused) return;
if (target.closest(".button-circle, #pauseBtn, .hud-top, .timer-wrapper")) return;
if (event.clientY < GAMEPLAY_SAFE_TOP) return;
const timerDx = event.clientX - window.innerWidth / 2;
const timerDy = event.clientY - window.innerHeight / 2;
if (timerDx * timerDx + timerDy * timerDy < Math.pow(isDesktop ? 102 : 80, 2)) return;
playSynthEffect("miss");
});
}
if (resumeBtn) {
resumeBtn.addEventListener("click", () => {
playSynthEffect("click");
resumeGame();
});
}
if (quitToHomeBtn) {
quitToHomeBtn.addEventListener("click", () => {
playSynthEffect("click");
returnToHome(true);
});
}
window.addEventListener("beforeunload", () => {
if (running && isPaused) savePausedGameState();
});
function handleFocusLoss() {
cgAudioMutedByFocus = true;
cgApplyAudioPolicy();
if (isResumingCountdown) {
clearCountdownTimeouts();
isResumingCountdown = false;
if (countdown) { countdown.style.display = "none"; hideAccessoryOverlay(); }
if (running) {
isPaused = true;
cgAudioPausedByGame = true;
activeButtons.forEach(b => { b.style.visibility = "hidden"; });
if (pauseOverlay) pauseOverlay.style.display = "flex";
savePausedGameState();
} else {
if (game) game.style.display = "none";
showHomeMenu();
}
} else if (running && !isPaused) {
pauseGame(true);
}
}
function handleFocusReturn() {
if (document.hidden) return;
cgAudioMutedByFocus = false;
cgApplyAudioPolicy();
}
document.addEventListener("visibilitychange", () => {
if (document.hidden) handleFocusLoss();
else handleFocusReturn();
});
window.addEventListener("blur", handleFocusLoss);
window.addEventListener("focus", handleFocusReturn);
document.addEventListener("freeze", handleFocusLoss);
window.addEventListener("pagehide", handleFocusLoss);
window.addEventListener("pageshow", handleFocusReturn);
let englishVoice = null;
function loadEnglishVoice() {
if (!("speechSynthesis" in window)) return;
const voices = window.speechSynthesis.getVoices();
if (!voices.length) return;
englishVoice =
voices.find(v => v.lang === "en-US" && /Google|Samantha|Microsoft Zira|Natural|Daniel/i.test(v.name)) ||
voices.find(v => v.lang.startsWith("en-")) ||
voices[0] || null;
}
if ("speechSynthesis" in window) {
loadEnglishVoice();
window.speechSynthesis.onvoiceschanged = loadEnglishVoice;
}
function speakEnglish(text, rate = 1.05, pitch = 1.1) {
if (!soundEnabled || cgAudioMutedByAd || cgAudioMutedBySdk || document.hidden || !("speechSynthesis" in window)) return;
try {
window.speechSynthesis.cancel();
const utter = new SpeechSynthesisUtterance(text);
if (!englishVoice) loadEnglishVoice();
if (englishVoice) utter.voice = englishVoice;
utter.lang = "en-US";
utter.rate = rate;
utter.pitch = pitch;
utter.volume = 1.0;
window.speechSynthesis.speak(utter);
} catch (e) {}
}
function hideAccessoryOverlay() {
const overlay = document.getElementById("accessoryOverlay");
if (overlay) {
overlay.dataset.step = "idle";
overlay.setAttribute("aria-hidden", "true");
}
const cd = document.getElementById("countdown");
if (cd) cd.classList.remove("countdown-hidden-by-accessory");
}
function updateAccessoryStep(text) {
const overlay = document.getElementById("accessoryOverlay");
if (!overlay) return;
let accId = "none";
if (window.ttProgressionEngine && typeof window.ttProgressionEngine.getEquippedAccessory === "function") {
accId = window.ttProgressionEngine.getEquippedAccessory() || "none";
}
const active = accId !== "none";
overlay.dataset.accessory = active ? accId : "none";
const stepKey = (text === "GO!") ? "go" : String(text);
overlay.dataset.step = active ? stepKey : "idle";
overlay.setAttribute("aria-hidden", active ? "false" : "true");
const cd = document.getElementById("countdown");
if (cd) cd.classList.toggle("countdown-hidden-by-accessory", active);
if (active) {
const digit = stepKey === "go" ? "" : stepKey;
const stage = overlay.querySelector(".acc-stage");
const nums = stage ? stage.querySelectorAll(".acc-num") : [];
nums.forEach(el => { el.textContent = digit; });
}
if (active && stepKey === "go") {
playSynthEffect("surge");
triggerWorldFlash("#ffe9a0", 0.3);
if (accId === "bomb") {
playSynthEffect("bomb");
triggerScreenShake(16, 500);
triggerWorldFlash("#ffffff", 0.6);
}
if (accId === "pistol") {
playSynthEffect("bang");
triggerScreenShake(7, 240);
triggerWorldFlash("#fff7d6", 0.45);
}
if (accId === "basketball") {
playSynthEffect("swish");
triggerScreenShake(9, 320);
triggerWorldFlash("#fde68a", 0.4);
if (window.timeTapFx && typeof window.timeTapFx.milestone === "function") {
try { window.timeTapFx.milestone(window.innerWidth / 2, window.innerHeight * 0.42, "SWISH!", "#f97316", 1.4); } catch (e) {}
}
}
if (accId === "hourglass") {
playSynthEffect("gold");
triggerWorldFlash("#fde68a", 0.45);
}
if (accId === "f1") {
triggerWorldFlash("#4ade80", 0.35);
}
}
}
function triggerCountdownStep(text, soundType, spokenWord, pitch = 1.05) {
countdown.textContent = text;
countdown.dataset.cdStep = text;
countdown.classList.remove("count-animate");
void countdown.offsetWidth;
countdown.classList.add("count-animate");
updateAccessoryStep(text);
playSynthEffect(soundType, false, pitch);
speakEnglish(spokenWord, 1.05, pitch);
}
function updateTimerVisuals() {
if (timerRingProgress) {
const ratio = Math.max(0, Math.min(1, time / MAX_TIME));
const offset = RING_CIRCUMFERENCE * (1 - ratio);
timerRingProgress.style.strokeDashoffset = offset.toFixed(1);
}
const currentState = isFrozen
? "frozen"
: (isSlowMo ? "slowmo" : (time <= 1.0 ? "panic" : (time <= 3.0 ? "warn" : "normal")));
if (currentState === lastTimerVisualState) return;
lastTimerVisualState = currentState;
if (timerRingProgress) {
if (currentState === "frozen") timerRingProgress.style.stroke = "#7dd3fc";
else if (currentState === "slowmo") timerRingProgress.style.stroke = "#e879f9";
else if (currentState === "panic") timerRingProgress.style.stroke = "#ef4444";
else if (currentState === "warn") timerRingProgress.style.stroke = "#facc15";
else timerRingProgress.style.stroke = "#4ade80";
}
timerCircle.classList.toggle("timer-frozen", isFrozen);
timerCircle.classList.toggle("timer-slowmo", isSlowMo && !isFrozen);
game.classList.toggle("freeze-active", isFrozen);
game.classList.toggle("slowmo-active", isSlowMo && !isFrozen);
game.classList.toggle("overdrive-active", overdriveRemainingMs > 0);
if (isFrozen) {
timerCircle.classList.remove("timer-panic");
return;
}
if (isSlowMo) {
timerCircle.style.background = "radial-gradient(circle at 30% 30%, #f5d0fe 0%, #c084fc 55%, #7e22ce 100%)";
timerCircle.style.boxShadow = "inset 0 8px 0 rgba(255,255,255,0.45), 0 11px 0 #581c87";
timerCircle.classList.remove("timer-panic");
return;
}
if (time <= 1.0) {
timerCircle.style.background = "radial-gradient(circle at 30% 30%, #fecaca 0%, #ef4444 50%, #b91c1c 100%)";
timerCircle.style.boxShadow = "inset 0 8px 0 rgba(255, 255, 255, 0.35), 0 11px 0 #7f1d1d";
timerCircle.classList.add("timer-panic");
} else {
timerCircle.style.background = "radial-gradient(circle at 30% 30%, #bfdbfe 0%, #3b82f6 50%, #1d4ed8 100%)";
timerCircle.style.boxShadow = "inset 0 6px 0 rgba(255, 255, 255, 0.32), 0 11px 0 #1e3a8a";
timerCircle.classList.remove("timer-panic");
}
}
function startGame(isRestored = false) {
running = true;
lastDisplayedTimeStr = "";
lastTimerVisualState = "";
cgGameplayStart();
clearPendingSpawns();
if (!isRestored) {
pauseCooldownUntil = 0;
normalSpawnsSinceLastSpecial = 8;
spawnPatternIndex = 0;
recentSameColorCoords.green.length = 0;
recentSameColorCoords.red.length = 0;
vacatedSpotsByColor.green.length = 0;
vacatedSpotsByColor.red.length = 0;
const staggerStep = isDesktop ? 220 : 95;
const staggerOffsets = Array.from({ length: MAX_TOTAL_BUTTONS }, (_, i) => i * staggerStep);
for (let i = 0; i < MAX_TOTAL_BUTTONS; i++) {
const cat = getNextBalancedCategory();
createButton(cat, staggerOffsets[i]);
}
}
updatePauseButtonUI();
updateTimerVisuals();
const TICK_MS = 50;
clearInterval(gameLoopInterval);
gameLoopInterval = setInterval(() => {
if (!running || isPaused) return;
if (pauseCooldownUntil > 0) updatePauseButtonUI();
if (overdriveRemainingMs > 0) {
overdriveRemainingMs = Math.max(0, overdriveRemainingMs - TICK_MS);
feverMusicTimer += TICK_MS;
if (feverMusicTimer >= 165) {
feverMusicTimer = 0;
playFeverRushBeat();
}
} else {
feverMusicTimer = 0;
}
if (isFrozen) {
freezeRemainingMs -= TICK_MS;
if (freezeRemainingMs <= 0) {
isFrozen = false;
freezeRemainingMs = 0;
}
}
if (isSlowMo) {
slowMoRemainingMs -= TICK_MS;
if (slowMoRemainingMs <= 0) {
isSlowMo = false;
slowMoRemainingMs = 0;
}
}
if (doubleBonus) {
doubleBonusRemainingMs -= TICK_MS;
if (doubleBonusRemainingMs <= 0) {
doubleBonus = false;
doubleBonusRemainingMs = 0;
}
}
const speedFactor = isSlowMo ? 0.4 : 1.0;
if (!isFrozen) {
const deltaSeconds = (TICK_MS / 1000) * speedFactor;
time = Math.max(0, Number((time - deltaSeconds).toFixed(3)));
const formattedT = time.toFixed(1);
if (formattedT !== lastDisplayedTimeStr) {
lastDisplayedTimeStr = formattedT;
timerCircle.textContent = formattedT;
}
if (time <= 1.0) {
panicTickCounter++;
if (panicTickCounter % 4 === 0 && time > 0) playSynthEffect("tick");
} else {
panicTickCounter = 0;
}
}
updateTimerVisuals();
if (time <= 0) {
gameOver();
return;
}
for (let i = activeButtons.length - 1; i >= 0; i--) {
const btn = activeButtons[i];
const rem = Number(btn.dataset.remainingMs) - TICK_MS * speedFactor;
btn.dataset.remainingMs = rem;
const totalMs = Math.max(1, Number(btn.dataset.totalMs) || baseButtonDuration);
const expiryRing = btn.querySelector(".btn-expiry-ring circle");
if (expiryRing) {
const ratio = Math.max(0, Math.min(1, rem / totalMs));
expiryRing.style.strokeDashoffset = (295.31 * (1 - ratio)).toFixed(1);
}
if (rem <= 0) removeButton(btn);
}
if (activeButtons.length + pendingSpawnTimers.length < MAX_TOTAL_BUTTONS) {
scheduleCalmSpawn(RESPAWN_CALM_DELAY_MS);
}
}, TICK_MS);
if (document.hidden) pauseGame(true);
}
function renderButtonInner(btn, type, valueText) {
let contentHtml = "";
if (type === "bomb") contentHtml = SPECIAL_SVGS.bomb + "BOMB";
else if (type === "ice") contentHtml = SPECIAL_SVGS.ice + "FREEZE";
else if (type === "clock") contentHtml = SPECIAL_SVGS.clock + "SLOW";
else if (type === "gold") contentHtml = SPECIAL_SVGS.gold + "2X TIME";
else contentHtml = valueText;
if (isDesktop && btn.dataset.key && KEY_LABELS[btn.dataset.key]) {
const keyChar = KEY_LABELS[btn.dataset.key];
btn.innerHTML = '<span class="pc-key-badge">' + keyChar + '</span><span class="pc-btn-subval">' + contentHtml + '</span>';
} else {
btn.innerHTML = contentHtml;
}
}
function computeFastSwapPosition(isPositiveType, currentCategory, oppositeCategory, btnSize) {
        const compactTimer = hasTouchInput || window.innerWidth <= 900;
        const timerRadius = compactTimer
            ? getTimerWrapperSize() / 2
            : (isDesktop ? 102 : 80);
        const minCenterDist = timerRadius + btnSize / 2 + (isDesktop ? 6 : 16);
        const minSameColorDist = isDesktop ? 225 : 175;
        const minSameHistoryDist = isDesktop ? 230 : 165;
        const colAlignTol = isDesktop ? 115 : 75;
        const rowAlignTol = isDesktop ? 80 : 48;
        const margin = 10;
        const topHudMargin = GAMEPLAY_SAFE_TOP;
        const bottomSafeMargin = 14;

        const viewport = getViewportSize();
        const screenW = viewport.width;
        const screenH = viewport.height;
        const centerX = screenW / 2;
        const centerY = screenH / 2;
        const cornerBlockX = screenW * 0.14;
        const cornerBlockY = screenH * 0.16;

        const minX = isDesktop ? screenW * 0.175 : margin;
        const maxX = isDesktop
            ? Math.max(minX + 4, screenW * 0.825 - btnSize)
            : Math.max(margin + 4, screenW - btnSize - margin);
        const minY = isDesktop ? Math.max(topHudMargin, screenH * 0.175) : topHudMargin;
        const maxY = isDesktop
            ? Math.max(minY + 4, Math.min(screenH - btnSize - bottomSafeMargin, screenH * 0.825 - btnSize))
            : Math.max(topHudMargin + 4, screenH - btnSize - bottomSafeMargin);

        const swapPool = vacatedSpotsByColor[oppositeCategory];
        const swapTarget = swapPool.length > 0 ? swapPool[swapPool.length - 1] : null;
        const sameHistory = recentSameColorCoords[currentCategory];

        const activeInfo = activeButtons.map(b => {
            const bx = parseFloat(b.style.left) || 0;
            const by = parseFloat(b.style.top) || 0;
            const bSz = Number(b.dataset.btnSize) || btnSize;
            const bPos = b.dataset.isPos === "1";
            return {
                cx: bx + bSz / 2,
                cy: by + bSz / 2,
                size: bSz,
                isPos: bPos,
                inTopHalf: (by + bSz / 2) < centerY
            };
        });

        const maxPerHalf = isPositiveType ? 2 : (isDesktop ? 1 : 2);
        let topSameCount = 0;
        let bottomSameCount = 0;
        for (let i = 0; i < activeInfo.length; i++) {
            if (activeInfo[i].isPos === isPositiveType) {
                if (activeInfo[i].inTopHalf) topSameCount++;
                else bottomSameCount++;
            }
        }

        function evaluateCandidate(cxCandidate, cyCandidate, strictMode) {
            if (isDesktop) {
                const inLeft = cxCandidate < cornerBlockX;
                const inRight = cxCandidate > screenW - cornerBlockX;
                const inTop = cyCandidate < cornerBlockY;
                const inBottom = cyCandidate > screenH - cornerBlockY;
                if ((inLeft || inRight) && (inTop || inBottom)) return false;
            }

            if (Math.hypot(cxCandidate - centerX, cyCandidate - centerY) < minCenterDist) {
                return false;
            }

            if (strictMode) {
                const inTop = cyCandidate < centerY;
                if (inTop && topSameCount >= maxPerHalf) return false;
                if (!inTop && bottomSameCount >= maxPerHalf) return false;
            }

            for (let i = 0; i < activeInfo.length; i++) {
                const ex = activeInfo[i];
                const dist = Math.hypot(cxCandidate - ex.cx, cyCandidate - ex.cy);
                const minNoOverlapDist = (btnSize + ex.size) / 2 + 18;
                if (dist < minNoOverlapDist) return false;

                if (strictMode && ex.isPos === isPositiveType) {
                    if (dist < minSameColorDist) return false;
                    if (Math.abs(cxCandidate - ex.cx) < colAlignTol) return false;
                    if (Math.abs(cyCandidate - ex.cy) < rowAlignTol) return false;
                }
            }

            if (strictMode) {
                for (let j = 0; j < sameHistory.length; j++) {
                    if (Math.hypot(cxCandidate - sameHistory[j].cx, cyCandidate - sameHistory[j].cy) < minSameHistoryDist) {
                        return false;
                    }
                }
            }

            return true;
        }

        if (swapTarget) {
            const spread = isDesktop ? 115 : 70;
            for (let t = 0; t < 30; t++) {
                const rx = Math.max(minX, Math.min(maxX, swapTarget.x + (Math.random() * 2 - 1) * spread));
                const ry = Math.max(minY, Math.min(maxY, swapTarget.y + (Math.random() * 2 - 1) * spread));
                const cx = rx + btnSize / 2;
                const cy = ry + btnSize / 2;
                if (evaluateCandidate(cx, cy, true)) {
                    swapPool.pop();
                    return { x: rx, y: ry, cx, cy };
                }
            }
        }

        for (let t = 0; t < 80; t++) {
            const rx = minX + Math.random() * (maxX - minX);
            const ry = minY + Math.random() * (maxY - minY);
            const cx = rx + btnSize / 2;
            const cy = ry + btnSize / 2;
            if (evaluateCandidate(cx, cy, true)) {
                return { x: rx, y: ry, cx, cy };
            }
        }

        for (let t = 0; t < 120; t++) {
            const rx = minX + Math.random() * (maxX - minX);
            const ry = minY + Math.random() * (maxY - minY);
            const cx = rx + btnSize / 2;
            const cy = ry + btnSize / 2;
            if (evaluateCandidate(cx, cy, false)) {
                return { x: rx, y: ry, cx, cy };
            }
        }

        const stepX = Math.max(14, (maxX - minX) / 10);
        const stepY = Math.max(14, (maxY - minY) / 14);
        for (let gx = minX; gx <= maxX; gx += stepX) {
            for (let gy = minY; gy <= maxY; gy += stepY) {
                const cx = gx + btnSize / 2;
                const cy = gy + btnSize / 2;
                if (evaluateCandidate(cx, cy, false)) {
                    return { x: gx, y: gy, cx, cy };
                }
            }
        }

        let bestPoint = { x: minX, y: minY, cx: minX + btnSize / 2, cy: minY + btnSize / 2 };
        let bestMinDist = -1;
        for (let gx = minX; gx <= maxX; gx += stepX) {
            for (let gy = minY; gy <= maxY; gy += stepY) {
                const cx = gx + btnSize / 2;
                const cy = gy + btnSize / 2;
                if (Math.hypot(cx - centerX, cy - centerY) < minCenterDist) continue;
                let localMin = Infinity;
                for (let i = 0; i < activeInfo.length; i++) {
                    const d = Math.hypot(cx - activeInfo[i].cx, cy - activeInfo[i].cy);
                    if (d < localMin) localMin = d;
                }
                if (localMin > bestMinDist) {
                    bestMinDist = localMin;
                    bestPoint = { x: gx, y: gy, cx, cy };
                }
            }
        }
        return bestPoint;
    }

    function createButton(forcedCategoryOrConfig = null, initialPenaltyMs = 0) {
        let type = "green";
        let key = "";
        let valueStr = "";
        const isSavedObject = forcedCategoryOrConfig && typeof forcedCategoryOrConfig === "object";

        if (isSavedObject) {
            type = forcedCategoryOrConfig.action;
            key = forcedCategoryOrConfig.key;
            valueStr = forcedCategoryOrConfig.value;
        } else {
            if (activeButtons.length >= MAX_TOTAL_BUTTONS) return;
            const category = (forcedCategoryOrConfig === "green" || forcedCategoryOrConfig === "red")
                ? forcedCategoryOrConfig
                : getNextBalancedCategory();

            let greenSlotsCount = 0;
            let redSlotsCount = 0;
            for (let i = 0; i < activeButtons.length; i++) {
                if (activeButtons[i].dataset.isPos === "1") greenSlotsCount++;
                else redSlotsCount++;
            }
            if (category === "green" && greenSlotsCount >= TARGET_GREEN_COUNT) return;
            if (category === "red" && redSlotsCount >= TARGET_RED_COUNT) return;
            type = category;

            let hasSpecialOnScreen = false;
            for (let i = 0; i < activeButtons.length; i++) {
                const a = activeButtons[i].dataset.action;
                if (a === "gold" || a === "ice" || a === "bomb" || a === "clock") {
                    hasSpecialOnScreen = true;
                    break;
                }
            }
            const canSpawnPowerup = !hasSpecialOnScreen && normalSpawnsSinceLastSpecial >= 6 && time < 3.0;
            const canSpawnBomb = !hasSpecialOnScreen && normalSpawnsSinceLastSpecial >= 6;

            if (type === "green" && canSpawnPowerup) {
                const specialBias = isDesktop ? 1.8 : 0.45;
                const rand = Math.random();
                if (rand < 0.008 * specialBias && !isSlowMo) type = "clock";
                else if (rand < 0.026 * specialBias && !isFrozen) type = "ice";
                else if (!doubleBonus && Math.random() < 0.001) type = "gold";
            } else if (type === "red" && canSpawnBomb) {
                if (Math.random() < 0.014) type = "bomb";
            }

            if (type === "gold" || type === "ice" || type === "bomb" || type === "clock") {
                normalSpawnsSinceLastSpecial = 0;
            } else {
                normalSpawnsSinceLastSpecial++;
            }

            // Assegna sempre un tasto unico tra (1, 0, J, S, Q): mai due lettere uguali sullo schermo
            const usedKeys = activeButtons.map(b => b.dataset.key);
            const freeKeys = pcKeys.filter(k => !usedKeys.includes(k));
            key = freeKeys.length > 0
                ? freeKeys[Math.floor(Math.random() * freeKeys.length)]
                : pcKeys[Math.floor(Math.random() * pcKeys.length)];
        }

        const btn = document.createElement("button");
        btn.classList.add("button-circle");
        if (isSavedObject) btn.style.animation = "none";

        // Anello di scadenza associato alla durata individuale del pulsante.
        const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        ring.setAttribute("class", "btn-expiry-ring");
        ring.setAttribute("viewBox", "0 0 100 100");
        const ringCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        ringCircle.setAttribute("cx", "50");
        ringCircle.setAttribute("cy", "50");
        ringCircle.setAttribute("r", "47");
        ringCircle.style.strokeDasharray = "295.31";
        ringCircle.style.strokeDashoffset = "0";
        ring.appendChild(ringCircle);

        let valueText = "";

        if (type === "green") {
            btn.classList.add("green");
            const greenProfiles = isDesktop ? DESKTOP_GREEN_PROFILES : MOBILE_GREEN_PROFILES;
            let greenProfileIndex = isSavedObject
                ? greenProfiles.findIndex(profile => Math.abs(profile.time - Number(valueStr)) < 0.001)
                : -1;
            if (greenProfileIndex < 0) greenProfileIndex = Math.floor(Math.random() * greenProfiles.length);
            const greenProfile = greenProfiles[greenProfileIndex];
            const value = isSavedObject
                ? Number(valueStr)
                : greenProfile.time;
            const savedPoints = Number(forcedCategoryOrConfig && forcedCategoryOrConfig.points);
            btn.dataset.points = String(savedPoints > 0 ? savedPoints : greenProfile.points);
            btn.dataset.value = value;
valueText = "+" + value.toFixed(3);
} else if (type === "red") {
btn.classList.add("red");
const redOptions = [0.4, 0.5, 0.6, 0.7];
const value = isSavedObject ? Number(valueStr) : redOptions[Math.floor(Math.random() * redOptions.length)];
btn.dataset.value = value;
valueText = "-" + value.toFixed(1);
} else if (type === "ice") {
btn.classList.add("ice");
} else if (type === "clock") {
btn.classList.add("clock");
} else if (type === "bomb") {
btn.classList.add("bomb");
} else {
btn.classList.add("gold");
valueText = "2X";
}
let durationMs = baseButtonDuration;
if (type === "green" && overdriveRemainingMs > 0) {
durationMs = Math.round(baseButtonDuration * 0.80);
}
const jitterFactor = isSavedObject ? 1.0 : (0.90 + Math.random() * 0.25);
const individualTotalMs = Math.round(durationMs * jitterFactor);
const effectiveRemMs = Math.max(260, individualTotalMs - initialPenaltyMs);
const isPositiveType = (type === "green" || type === "gold" || type === "ice" || type === "clock");
const currentCategory = isPositiveType ? "green" : "red";
const oppositeCategory = isPositiveType ? "red" : "green";
const btnSize = getPlayButtonSize(type);
btn.dataset.key = key;
btn.dataset.action = type;
btn.dataset.isPos = isPositiveType ? "1" : "0";
btn.dataset.btnSize = btnSize;
btn.dataset.totalMs = isSavedObject ? (forcedCategoryOrConfig.totalMs || individualTotalMs) : individualTotalMs;
btn.dataset.remainingMs = isSavedObject ? forcedCategoryOrConfig.remainingMs : effectiveRemMs;
btn.style.width = btnSize + "px";
btn.style.height = btnSize + "px";
renderButtonInner(btn, type, valueText);
const expiryRatio = Math.max(0, Math.min(1, Number(btn.dataset.remainingMs) / Math.max(1, Number(btn.dataset.totalMs))));
ringCircle.style.strokeDashoffset = (295.31 * (1 - expiryRatio)).toFixed(1);
btn.appendChild(ring);
let x = 0;
let y = 0;
if (isSavedObject) {
const savedX = Number(forcedCategoryOrConfig.left);
const savedY = Number(forcedCategoryOrConfig.top);
x = Number.isFinite(savedX) ? savedX : 10;
y = Number.isFinite(savedY) ? savedY : GAMEPLAY_SAFE_TOP;
} else {
const pos = computeFastSwapPosition(isPositiveType, currentCategory, oppositeCategory, btnSize);
x = pos.x;
y = pos.y;
}
const viewport = getViewportSize();
const maxX = Math.max(0, viewport.width - btnSize);
const maxY = Math.max(0, viewport.height - btnSize);
const minY = Math.min(GAMEPLAY_SAFE_TOP, maxY);
x = Math.min(maxX, Math.max(0, Number.isFinite(x) ? x : 10));
y = Math.min(maxY, Math.max(minY, Number.isFinite(y) ? y : minY));
if (!isSavedObject) {
recentSameColorCoords[currentCategory].push({
x,
y,
cx: x + btnSize / 2,
cy: y + btnSize / 2
});
if (recentSameColorCoords[currentCategory].length > 5) {
recentSameColorCoords[currentCategory].shift();
}
}
btn.style.left = x + "px";
btn.style.top = y + "px";
let lastActivationAt = -Infinity;
const activateFromInput = (event) => {
if (event.type === "pointerdown" && event.pointerType === "mouse" && event.button !== 0) return;
if (event.cancelable) event.preventDefault();
event.stopPropagation();
const now = performance.now();
if (now - lastActivationAt < 160) return;
lastActivationAt = now;
activateButton(btn);
};
btn.addEventListener("pointerdown", activateFromInput, { passive: false });
if (!("PointerEvent" in window)) {
btn.addEventListener("touchstart", activateFromInput, { passive: false });
}
btn.addEventListener("click", (event) => {
if (event.detail === 0) activateFromInput(event);
});
game.appendChild(btn);
activeButtons.push(btn);
}
function spawnStars(x, y, mode) {
let count = 8;
let colors = ["#4ade80", "#bbf7d0", "#ffffff"];
let isDiamond = false;
if (mode === "gold") { count = 14; colors = ["#fde047", "#f59e0b", "#ffffff"]; isDiamond = true; }
else if (mode === "ice") { count = 14; colors = ["#ffffff", "#bae6fd", "#38bdf8", "#0284c7"]; isDiamond = true; }
else if (mode === "clock") { count = 12; colors = ["#f5d0fe", "#c084fc", "#fde047"]; isDiamond = true; }
else if (mode === "bomb") { count = 16; colors = ["#ef4444", "#f97316", "#facc15", "#1e293b"]; }
const frag = document.createDocumentFragment();
for (let i = 0; i < count; i++) {
const spark = document.createElement("span");
spark.className = "fx-spark" + (isDiamond ? " diamond" : "");
const size = (6 + Math.random() * 6).toFixed(0) + "px";
const color = colors[Math.floor(Math.random() * colors.length)];
spark.style.width = size;
spark.style.height = size;
spark.style.background = color;
const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.4);
const radius = 22 + Math.random() * 38;
spark.style.left = x + "px";
spark.style.top = y + "px";
spark.style.setProperty("--dx", (Math.cos(angle) * radius) + "px");
spark.style.setProperty("--dy", (Math.sin(angle) * radius) + "px");
frag.appendChild(spark);
setTimeout(() => { if (spark.parentNode) spark.remove(); }, 420);
}
game.appendChild(frag);
}
function updateChronoCore(pulse) {
const orbit = document.getElementById("chronoOrbit");
if (!orbit) return;
const tier = Math.min(4, Math.floor(comboCount / 25));
orbit.dataset.tier = String(tier);
if (pulse) {
orbit.classList.remove("chrono-pulse");
void orbit.offsetWidth;
orbit.classList.add("chrono-pulse");
}
}
function activateButton(btn) {
if (!btn || !btn.parentNode || !running || isPaused) return;
const action = btn.dataset.action;
const btnLeft = parseFloat(btn.style.left) || 0;
const btnTop = parseFloat(btn.style.top) || 0;
const btnSz = Number(btn.dataset.btnSize) || getPlayButtonSize();
const centerX = btnLeft + btnSz / 2;
const centerY = btnTop + btnSz / 2;
if (window.timeTapFx) {
const impactColors = {
green: "#4ade80",
red: "#fb4b5b",
ice: "#7dd3fc",
clock: "#c084fc",
bomb: "#ff5b36",
gold: "#facc15"
};
window.timeTapFx.burst(centerX, centerY, impactColors[action] || "#ffffff", action === "bomb" ? 30 : 12, action === "bomb" ? 1.25 : 0.8);
}
if (action === "green") {
const wasCritical = time <= 0.6 && !isFrozen;
const value = Number(btn.dataset.value);
const addedTime = doubleBonus ? value * 2 : value;
const rawNextTime = Number((time + addedTime).toFixed(3));
if (rawNextTime >= MAX_TIME) {
time = MAX_TIME;
triggerMaxCapFeedback();
} else {
time = rawNextTime;
}
comboCount++;
if (comboCount > maxComboRun) maxComboRun = comboCount;
document.documentElement.style.setProperty("--combo-energy", Math.min(1, comboCount / 100).toFixed(3));
updateChronoCore(true);
if (comboCount > 0 && comboCount % 25 === 0) {
const chronoColors = { 25: "#7dd3fc", 50: "#a78bfa", 75: "#f472b6", 100: "#fde047", 125: "#4ade80", 150: "#fb923c" };
const mColor = chronoColors[comboCount] || "#fde047";
triggerWorldFlash(mColor, 0.2);
spawnImpactBurst(window.innerWidth / 2, window.innerHeight / 2, mColor, 26, 1.1);
if (window.timeTapFx) window.timeTapFx.milestone(window.innerWidth / 2, window.innerHeight * 0.55, "COMBO x" + comboCount + "!", mColor, 1.25);
playSynthEffect("milestone");
}
if (comboCount === 15 && window.timeTapFx) {
window.timeTapFx.text(centerX, centerY - 24, "COMBO x15", "#fff4b1", 31);
} else if ([5, 10, 20, 30].includes(comboCount) && window.timeTapFx) {
const milestoneColor = comboCount >= 20 ? "#ffd84c" : "#7de8ff";
window.timeTapFx.milestone(centerX, centerY, "COMBO x" + comboCount, milestoneColor, comboCount >= 20 ? 1.2 : 1);
}
const basePoints = 100 + comboCount * 20;
const rawPoints = Number(btn.dataset.points) || basePoints;
const earnedPoints = Math.round(rawPoints * SCORE_REWARD_MULTIPLIER * (isDesktop ? 1.5 : 1));
score += earnedPoints;
if (window.ttProgressionEngine) {
window.ttProgressionEngine.onGreenHit(score, comboCount);
}
if (timerCircle) {
timerCircle.classList.remove("timer-bounce");
requestAnimationFrame(() => {
if (running) timerCircle.classList.add("timer-bounce");
});
}
spawnTapRipple(centerX, centerY, doubleBonus ? "#fde047" : "#4ade80");
spawnStars(centerX, centerY, "green");
spawnFloatingText(
centerX,
centerY,
(doubleBonus ? "2X +" : "+") + earnedPoints,
doubleBonus ? "#facc15" : "#4ade80"
);
if (comboCount > 0 && comboCount % 180 === 0) {
const mult = Math.floor(comboCount / 180);
playSynthEffect("explosion180");
speakEnglish("Combo " + comboCount + " times " + mult + "!", 1.1, 1.18);
} else if (comboCount === 101) {
playSynthEffect("newrecord");
showMessage("+10% XP BONUS!", "Ten percent X P bonus!");
} else if (comboCount === 201) {
playSynthEffect("newrecord");
showMessage("+20% XP BONUS!", "Twenty percent X P bonus!");
} else if (comboCount > 0 && comboCount % 80 === 0) {
overdriveRemainingMs = 6000;
feverNoteStep = 0;
playSynthEffect("fever");
playFeverRushBeat();
spawnImpactBurst(window.innerWidth / 2, window.innerHeight / 2, "#ffd84c", 34, 1.2);
if (window.timeTapFx) window.timeTapFx.milestone(window.innerWidth / 2, window.innerHeight / 2, "FEVER!", "#ffd84c", 1.45);
triggerWorldFlash("#ffe88a", 0.26);
showMessage("FEVER x" + comboCount + "!", "Fever mode!");
} else if (wasCritical) {
if (window.timeTapFx) window.timeTapFx.text(centerX, centerY - 24, "PERFECT!", "#fff8d5", 31);
triggerScreenShake();
playSynthEffect("epic");
showMessage("EPIC SAVE!", "Epic save!");
} else {
playSynthEffect("green");
checkComboMessages();
}
} else if (action === "red") {
triggerScreenShake();
playSynthEffect("red");
const value = Number(btn.dataset.value);
time = Number((time - value).toFixed(3));
comboCount = 0;
updateChronoCore(false);
overdriveRemainingMs = 0;
spawnTapRipple(centerX, centerY, "#ef4444");
spawnFloatingText(centerX, centerY, "-" + value.toFixed(1) + "s", "#f87171");
if (time <= 0) {
time = 0;
lastDisplayedTimeStr = "0.0";
timerCircle.textContent = "0.0";
removeButton(btn);
gameOver();
return;
}
} else if (action === "ice") {
playSynthEffect("ice");
isFrozen = true;
freezeRemainingMs = isDesktop ? 1700 : 1000;
lastTimerVisualState = "";
updateTimerVisuals();
spawnTapRipple(centerX, centerY, "#38bdf8");
spawnStars(centerX, centerY, "ice");
spawnFloatingText(centerX, centerY, isDesktop ? "FREEZE 1.7s!" : "FREEZE 1s!", "#7dd3fc");
showMessage("FREEZE!", "Freeze!");
} else if (action === "clock") {
playSynthEffect("clock");
isSlowMo = true;
slowMoRemainingMs = isDesktop ? 2550 : 1500;
lastTimerVisualState = "";
updateTimerVisuals();
spawnTapRipple(centerX, centerY, "#c084fc");
spawnStars(centerX, centerY, "clock");
spawnFloatingText(centerX, centerY, isDesktop ? "SLOW 2.55s!" : "SLOW 1.5s!", "#e9d5ff");
showMessage("SLOW TIME!", "Slow time!");
} else if (action === "bomb") {
triggerScreenShake();
playSynthEffect("bomb");
spawnImpactBurst(centerX, centerY, "#ff5b36", 38, 1.25);
triggerWorldFlash("#ff593a", 0.34);
spawnTapRipple(centerX, centerY, "#ef4444");
spawnStars(centerX, centerY, "bomb");
spawnFloatingText(centerX, centerY, "BOOM!", "#ef4444");
time = 0;
lastDisplayedTimeStr = "0.0";
timerCircle.textContent = "0.0";
removeButton(btn);
gameOver();
return;
} else if (action === "gold") {
playSynthEffect("gold");
doubleBonus = true;
doubleBonusRemainingMs = isDesktop ? 1700 : 1000;
spawnTapRipple(centerX, centerY, "#fde047");
spawnStars(centerX, centerY, "gold");
spawnFloatingText(centerX, centerY, isDesktop ? "2X TIME 1.7s!" : "2X TIME 1s!", "#facc15");
showMessage("2X TIME!", "Double time!");
}
const fmtT = time.toFixed(1);
lastDisplayedTimeStr = fmtT;
timerCircle.textContent = fmtT;
scoreText.textContent = "SCORE: " + fmtNum(score);
comboText.textContent = "COMBO " + comboCount;
comboText.classList.toggle("combo-fire", comboCount >= 10);
updateTimerVisuals();
removeButton(btn);
}
function checkComboMessages() {
if (comboCount === 5) { playSynthEffect("milestone"); showMessage("GREAT!", "Great!"); }
else if (comboCount === 10) { playSynthEffect("milestone"); showMessage("FANTASTIC!", "Fantastic!"); }
else if (comboCount === 15) { playSynthEffect("milestone"); showMessage("AMAZING!", "Amazing!"); }
else if (comboCount === 20) { playSynthEffect("milestone"); showMessage("UNBELIEVABLE!", "Unbelievable!"); }
else if (comboCount > 0 && comboCount % 50 === 0) {
playSynthEffect("surge");
showMessage("ON FIRE!", "On fire!");
}
else if (comboCount > 0 && comboCount % 25 === 0 && comboCount % 80 !== 0) {
playSynthEffect("milestone");
showMessage("LEGENDARY!", "Legendary!");
}
}
function showMessage(text, spokenText = "") {
clearTimeout(messageTimeout);
specialMessage.textContent = text;
specialMessage.style.display = "none";
void specialMessage.offsetWidth;
specialMessage.style.display = "block";
if (spokenText) speakEnglish(spokenText, 1.08, 1.12);
messageTimeout = setTimeout(() => {
specialMessage.style.display = "none";
}, 1100);
}
function removeButton(btn) {
if (!btn) return;
const oldX = parseFloat(btn.style.left);
const oldY = parseFloat(btn.style.top);
const isPos = btn.dataset.isPos === "1";
const cat = isPos ? "green" : "red";
const size = Number(btn.dataset.btnSize) || getPlayButtonSize();
if (!Number.isNaN(oldX) && !Number.isNaN(oldY)) {
const removedPos = {
x: oldX,
y: oldY,
cx: oldX + size / 2,
cy: oldY + size / 2
};
vacatedSpotsByColor[cat].push(removedPos);
if (vacatedSpotsByColor[cat].length > 4) {
vacatedSpotsByColor[cat].shift();
}
recentSameColorCoords[cat].push(removedPos);
if (recentSameColorCoords[cat].length > 5) {
recentSameColorCoords[cat].shift();
}
}
const index = activeButtons.indexOf(btn);
if (index > -1) activeButtons.splice(index, 1);
if (btn.parentNode) btn.remove();
if (running && !isPaused) {
scheduleCalmSpawn(RESPAWN_CALM_DELAY_MS);
}
}
function gameOver() {
if (ostrichTotemActiveRun) {
ostrichTotemActiveRun = false;
pendingOstrichActivation = false;
updateOstrichTotemHudBadge();
triggerOstrichTotemRevive();
return;
}
running = false;
isPaused = false;
clearSavedPausedState();
pauseCooldownUntil = 0;
isFrozen = false;
isSlowMo = false;
doubleBonus = false;
overdriveRemainingMs = 0;
if (pauseOverlay) pauseOverlay.style.display = "none";
cgGameplayStop();
cgAudioPausedByGame = false;
cgApplyAudioPolicy();
updatePauseButtonUI();
clearInterval(gameLoopInterval);
gameLoopInterval = null;
clearPendingSpawns();
while (activeButtons.length > 0) {
const b = activeButtons.shift();
if (b && b.parentNode) b.remove();
}
game.style.display = "none";
game.classList.remove("overdrive-active", "slowmo-active", "freeze-active");
timerCircle.classList.remove("timer-panic", "timer-frozen", "timer-slowmo", "timer-max-cap");
finalizeRunStatsAndShowSummary();
}
function animateScoreCounter(element, target, onComplete) {
let current = 0;
const duration = 950;
const steps = 28;
const increment = Math.max(1, Math.ceil(target / steps));
const intervalTime = duration / steps;
const counter = setInterval(() => {
current += increment;
if (current >= target) {
current = target;
clearInterval(counter);
element.textContent = fmtNum(current);
if (onComplete) onComplete();
} else {
element.textContent = fmtNum(current);
}
}, intervalTime);
}
function launchFreshNewRun(skipOstrichPrompt = false) {
if (!skipOstrichPrompt) {
const totemApi = window.ttProgressionEngine;
if (totemApi && typeof totemApi.getOstrichTotems === "function" && totemApi.getOstrichTotems() > 0) {
showOstrichTotemPrompt((activated) => {
if (activated && totemApi.consumeOstrichTotem && totemApi.consumeOstrichTotem()) {
pendingOstrichActivation = true;
}
launchFreshNewRun(true);
});
return;
}
}
clearCountdownTimeouts();
clearSavedPausedState();
clearTimeout(messageTimeout);
specialMessage.style.display = "none";
initAudio();
stopHomeSymphony();
menu.style.display = "none";
gameOverScreen.style.display = "none";
if (pauseOverlay) pauseOverlay.style.display = "none";
if (confirmNewRunModal) confirmNewRunModal.style.display = "none";
if (postGameItemPromptModal) postGameItemPromptModal.style.display = "none";
game.style.display = "block";
game.classList.remove("overdrive-active", "slowmo-active", "freeze-active");
time = baseTime;
score = 0;
comboCount = 0;
updateChronoCore(false);
maxComboRun = 0;
document.documentElement.style.setProperty("--combo-energy", "0");
doubleBonus = false;
isFrozen = false;
isSlowMo = false;
isPaused = false;
cgAudioPausedByGame = false;
cgApplyAudioPolicy();
secondChanceUsed = false;
normalSpawnsSinceLastSpecial = 8;
freezeRemainingMs = 0;
slowMoRemainingMs = 0;
doubleBonusRemainingMs = 0;
overdriveRemainingMs = 0;
pauseCooldownUntil = 0;
autoStartNewRunAfterSummary = false;
pendingResultsAfterPrompt = false;
ostrichTotemActiveRun = pendingOstrichActivation;
pendingOstrichActivation = false;
updateOstrichTotemHudBadge();
if (playAgainBtn) playAgainBtn.textContent = localizedUiText("GIOCA", "PLAY");
lastDisplayedTimeStr = "";
lastTimerVisualState = "";
updatePauseButtonUI();
if (window.ttProgressionEngine) {
window.ttProgressionEngine.onRunStart();
}
timerCircle.textContent = time.toFixed(1);
timerCircle.classList.remove("timer-panic", "timer-frozen", "timer-slowmo", "timer-max-cap");
updateTimerVisuals();
scoreText.textContent = "SCORE: 0";
comboText.textContent = "COMBO 0";
comboText.classList.remove("combo-fire");
countdown.style.display = "block";
triggerCountdownStep("3", "beep", "Three!", 1.0);
scheduleCountdownTimeout(() => triggerCountdownStep("2", "beep", "Two!", 1.05), 1000);
scheduleCountdownTimeout(() => triggerCountdownStep("1", "beep", "One!", 1.1), 2000);
scheduleCountdownTimeout(() => triggerCountdownStep("GO!", "go", "Go", 1.15), 3000);
scheduleCountdownTimeout(() => {
countdown.style.display = "none"; hideAccessoryOverlay();
startGame(false);
}, 4000);
}
function restoreAndResumeSavedRun() {
const raw = localStorage.getItem(PAUSE_STATE_KEY);
if (!raw) {
launchFreshNewRun();
return;
}
let saved = null;
try { saved = JSON.parse(raw); } catch (e) { saved = null; }
if (!saved || typeof saved.time !== "number" || saved.time <= 0) {
launchFreshNewRun();
return;
}
time = saved.time;
score = saved.score || 0;
comboCount = saved.comboCount || 0;
maxComboRun = saved.maxComboRun || comboCount;
secondChanceUsed = Boolean(saved.secondChanceUsed);
pauseCooldownUntil = Number(saved.pauseCooldownUntil) || 0;
ostrichTotemActiveRun = Boolean(saved.ostrichTotemActive);
updateOstrichTotemHudBadge();
doubleBonus = Boolean(saved.doubleBonus);
doubleBonusRemainingMs = saved.doubleBonusRemainingMs || 0;
isFrozen = Boolean(saved.isFrozen);
freezeRemainingMs = saved.freezeRemainingMs || 0;
isSlowMo = Boolean(saved.isSlowMo);
slowMoRemainingMs = saved.slowMoRemainingMs || 0;
overdriveRemainingMs = saved.overdriveRemainingMs || 0;
lastDisplayedTimeStr = "";
lastTimerVisualState = "";
while (activeButtons.length > 0) {
const b = activeButtons.shift();
if (b && b.parentNode) b.remove();
}
if (Array.isArray(saved.buttons)) {
saved.buttons.forEach(cfg => createButton(cfg));
}
activeButtons.forEach(b => { b.style.visibility = "hidden"; });
timerCircle.textContent = time.toFixed(1);
scoreText.textContent = "SCORE: " + fmtNum(score);
comboText.textContent = "COMBO " + comboCount;
comboText.classList.toggle("combo-fire", comboCount >= 10);
updateTimerVisuals();
running = true;
isPaused = true;
updatePauseButtonUI();
runResumeCountdown(() => {
isPaused = false;
activeButtons.forEach(b => { b.style.visibility = "visible"; });
clearSavedPausedState();
updatePauseButtonUI();
startGame(true);
});
}
function concludeAbandonedSavedRun() {
const raw = localStorage.getItem(PAUSE_STATE_KEY);
if (!raw) return false;
let saved;
try { saved = JSON.parse(raw); } catch (e) { saved = null; }
if (!saved || typeof saved.time !== "number" || saved.time <= 0) {
clearSavedPausedState();
return false;
}
time = saved.time;
score = Math.max(0, Number(saved.score) || 0);
comboCount = Math.max(0, Number(saved.comboCount) || 0);
maxComboRun = Math.max(comboCount, Number(saved.maxComboRun) || 0);
secondChanceUsed = Boolean(saved.secondChanceUsed);
ostrichTotemActiveRun = false;
pendingOstrichActivation = false;
updateOstrichTotemHudBadge();
gameOver();
return true;
}
playBtn.addEventListener("click", () => {
playSynthEffect("click");
if (hasSavedRun()) restoreAndResumeSavedRun();
else launchFreshNewRun();
});
if (discardSavedBtn && confirmNewRunModal) {
discardSavedBtn.addEventListener("click", () => {
playSynthEffect("click");
confirmNewRunModal.style.display = "flex";
});
}
if (confirmNewRunYesBtn && confirmNewRunModal) {
confirmNewRunYesBtn.addEventListener("click", () => {
playSynthEffect("click");
confirmNewRunModal.style.display = "none";
autoStartNewRunAfterSummary = true;
if (!concludeAbandonedSavedRun()) launchFreshNewRun();
});
}
if (confirmNewRunNoBtn && confirmNewRunModal) {
confirmNewRunNoBtn.addEventListener("click", () => {
playSynthEffect("click");
confirmNewRunModal.style.display = "none";
});
}
playAgainBtn.addEventListener("click", () => {
if (isAnimatingRecord) return;
playSynthEffect("click");
if (cgGamesPlayedCounter > 0 && cgGamesPlayedCounter % 3 === 0) {
cgShowMidgameAd(() => {
launchFreshNewRun();
});
} else {
launchFreshNewRun();
}
});
if (homeBtn) {
homeBtn.addEventListener("click", () => {
if (isAnimatingRecord) return;
playSynthEffect("click");
returnToHome(false);
});
}
if (postGameItemPromptModal) {
const revealPendingRunResults = () => {
if (!pendingResultsAfterPrompt) return;
if (postGameItemPromptModal.style.display === "flex") return;
pendingResultsAfterPrompt = false;
if (gameOverScreen) gameOverScreen.style.display = "flex";
};
new MutationObserver(revealPendingRunResults).observe(postGameItemPromptModal, { attributes: true, attributeFilter: ["style"] });
}
// --- TASTIERA SU COMPUTER: 1, 0, J, S, Q PER I PULSANTI + D / SPAZIO PER PAUSA ---
document.addEventListener("keydown", (event) => {
if (event.repeat) return;
if ((event.code === "KeyD" || event.code === "Space") && running && !isResumingCountdown) {
event.preventDefault();
if (isPaused) { playSynthEffect("click"); resumeGame(); }
else if (pauseCooldownUntil <= Date.now()) { playSynthEffect("click"); pauseGame(); }
return;
}
if (!running || isPaused || isResumingCountdown) return;
const codeMap = {
Digit1: "Digit1", Numpad1: "Digit1",
Digit0: "Digit0", Numpad0: "Digit0",
KeyJ: "KeyJ",
KeyS: "KeyS",
KeyQ: "KeyQ"
};
const mappedCode = codeMap[event.code];
if (mappedCode) {
event.preventDefault();
const targetBtn = activeButtons.find(b => b.dataset.key === mappedCode && b.parentNode);
if (targetBtn) {
activateButton(targetBtn);
} else {
playSynthEffect("miss");
}
}
});
window.spawnImpactBurst = spawnImpactBurst;
window.triggerWorldFlash = triggerWorldFlash;
window.cgHappyTime = cgHappyTime;
window.playSynthEffect = playSynthEffect;
window.stopHomeSymphony = stopHomeSymphony;
window.startHomeSymphony = startHomeSymphony;
window.playSparkleNote = (freq, dur = 0.22, vol = 0.085) => {
const ctx = ensureAudioContext();
if (ctx) playSymphonyNote(freq, dur, ctx.currentTime, vol, "sine");
};
window.ttCoreBridge = {
        playXpSound: () => playSynthEffect("xpclaim"),
        playClick: () => playSynthEffect("click"),
        playWhoosh: () => playSynthEffect("whoosh"),
        playError: () => playSynthEffect("error"),
        playChestOpen: () => playSynthEffect("chest"),
        playChestRarity: (rarity) => playSynthEffect("chest-" + rarity),
        playNewRecord: () => playSynthEffect("newrecord"),
        speak: (txt) => speakEnglish(txt, 1.08, 1.15),
        fireworks: (container) => launchFireworksShow(container),
        syncCloudNow: () => syncPlayerToCloud(playerUsername),
        showRewardedAd: (onReward, onSkip) => cgShowRewardedAd(onReward, onSkip),
        setPlayerUsername: (newName, oldName = "") => {
            playerUsername = newName;
            localStorage.setItem("timeTapUsername", playerUsername);
            refreshAllProfileAndRankUI();
            syncPlayerToCloud(playerUsername, oldName);
        },
        refreshXPBar: (fromXP) => {
            storedBonusXP = Number(localStorage.getItem("storedBonusXP")) || 0;
            refreshAllProfileAndRankUI(fromXP);
            checkAndTriggerRankUpCelebration();
        },
        getCurrentXP: () => calculateTotalXP(),
        reviveRun: () => reviveRunWithInventoryToken(),
        applyRunXpMultiplier: (mult) => {
            if (runXpBoostApplied || lastRunBaseEarnedXP <= 0) return 0;
            runXpBoostApplied = true;
            const before = calculateTotalXP();
            const extraXP = Math.round(lastRunBaseEarnedXP * (mult - 1));
            storedBonusXP += extraXP;
            localStorage.setItem("storedBonusXP", storedBonusXP);
            const after = calculateTotalXP();
            if (xpEarnedBadge) {
                xpEarnedBadge.textContent = "+" + fmtNum(lastRunBaseEarnedXP + extraXP) + " XP (BOOSTED!)" + pcXPBonusBadgeLabel;
            }
            const { nextTier: nAfter } = getCurrentAndNextTier(after);
            if (goXpProgressText) {
                goXpProgressText.textContent = nAfter
                    ? formatProgress(after, nAfter.xpRequired) + " XP"
                    : fmtNum(after) + " XP";
            }
            if (goXpBarFill) {
                goXpBarFill.style.width = computeSegmentPercent(after).toFixed(1) + "%";
            }
            refreshAllProfileAndRankUI(before);
            return extraXP;
        }
    };

    const TUTORIAL_DONE_KEY = "timeTapTutorialDone_v1";
    const tutorialOverlayEl = document.getElementById("tutorialOverlay");
    const tutorialDoneBtnEl = document.getElementById("tutorialDoneBtn");
    function applyTutorialLocalization() {
        const set = (id, it, en) => { const el = document.getElementById(id); if (el) el.textContent = localizedUiText(it, en); };
        set("tutorialTitle", "COME SI GIOCA!", "HOW TO PLAY!");
        set("tutorialStep1Title", "TAPPA I PULSANTI VERDI!", "TAP THE GREEN BUTTONS!");
        set("tutorialStep1Desc", "Ogni tocco aggiunge TEMPO e PUNTI alla partita.", "Every tap adds TIME and POINTS to your run.");
        set("tutorialStep2Title", "EVITA QUELLI ROSSI!", "AVOID THE RED ONES!");
        set("tutorialStep2Desc", "I pulsanti rossi tolgono tempo e azzerano la combo.", "Red buttons steal your time and reset your combo.");
        set("tutorialStep3Title", "CONCATENA PER LA COMBO!", "CHAIN FOR COMBO!");
        set("tutorialStep3Desc", "Combo alte = punti enormi. Se il timer arriva a 0, hai perso!", "High combos = huge points. If the timer hits 0, you lose!");
        set("tutorialDoneBtn", "CAPITO — GIOCHIAMO!", "GOT IT — LET'S PLAY!");
    }
    function maybeShowFirstTimeTutorial() {
        if (!tutorialOverlayEl) return;
        if (localStorage.getItem(TUTORIAL_DONE_KEY) === "1") return;
        if (onboardingScreen && onboardingScreen.style.display !== "none") return;
        applyTutorialLocalization();
        tutorialOverlayEl.style.display = "flex";
        playSynthEffect("milestone");
    }
    if (tutorialDoneBtnEl && tutorialOverlayEl) {
        tutorialDoneBtnEl.addEventListener("click", () => {
            localStorage.setItem(TUTORIAL_DONE_KEY, "1");
            tutorialOverlayEl.style.display = "none";
            playSynthEffect("go");
            triggerWorldFlash("#4ade80", 0.2);
        });
    }

    function enterHomeScreen() {
        refreshAllProfileAndRankUI();
        showHomeMenu();
        syncPlayerToCloud(playerUsername);
        checkAndTriggerRankUpCelebration();
        startHomeSymphony();
        maybeShowFirstTimeTutorial();
    }

    async function runStartupSequence() {
        if (onboardingScreen) onboardingScreen.style.display = "none";
        if (!playerUsername || containsProfanity(playerUsername)) {
            playerUsername = (window.__cgSuggestedName && !containsProfanity(window.__cgSuggestedName))
                ? window.__cgSuggestedName
                : await generateUniqueProUsername();
            localStorage.setItem("timeTapUsername", playerUsername);
        }
        enterHomeScreen();
    }

    if (saveProfileBtn && usernameInput) {
        saveProfileBtn.addEventListener("click", async () => {
            if (playerUsername) return;
            const chosen = sanitizeUsernameKey(usernameInput.value);
            if (chosen.length < 2) {
                showErrorBox(onboardingErrorMsg, "USE AT LEAST 2 LETTERS/NUMBERS!");
                usernameInput.focus();
                return;
            }
            if (containsProfanity(chosen)) {
                playSynthEffect("red");
                showErrorBox(onboardingErrorMsg, "OFFENSIVE USERNAME NOT ALLOWED!");
                usernameInput.focus();
                return;
            }
            saveProfileBtn.disabled = true;
            saveProfileBtn.textContent = "CHECKING...";
            const isFree = await checkUsernameAvailable(chosen);
            saveProfileBtn.disabled = false;
            saveProfileBtn.textContent = "START PLAYING";
            if (!isFree) {
                playSynthEffect("red");
                showErrorBox(onboardingErrorMsg, "USERNAME ALREADY IN USE!");
                usernameInput.focus();
                return;
            }
            hideErrorBox(onboardingErrorMsg);
            playerUsername = chosen;
            localStorage.setItem("timeTapUsername", playerUsername);
            initAudio();
            playSynthEffect("newrecord");
            await syncPlayerToCloud(playerUsername);
            if (onboardingScreen) onboardingScreen.style.display = "none";
            enterHomeScreen();
        });
    }

    runStartupSequence();
}

(function initTimeTapProgressionV2() {
    const SUPABASE_URL = "https://jnhkktvtxbsfbrafsnig.supabase.co";
    const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpuaGtrdHZ0eGJzZmJyYWZzbmlnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0NTMzNjAsImV4cCI6MjExMTAyOTM2MH0.xRde38jj8K1cBpbXIIDyc14OMSsjRVUMkqTEvwDq2Tw";
    const STATE_KEY = "timeTapProgressionState_v3";
    const MAX_ITEM_STACK = 10;
    const OSTRICH_TOTEM_MAX_STACK = 5;
    const ROMAN_NUMERALS = ["", "I", "II", "III", "IV", "V"];
    const userAgentMobileV2 = /Android|iPhone|iPad|iPod|Tablet|Mobile/i.test(navigator.userAgent || "");
    const macIntelTouchV2 = navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1;
    const hasTouchInput = (navigator.maxTouchPoints || 0) > 0 ||
        ("ontouchstart" in window) ||
        (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
        userAgentMobileV2 || macIntelTouchV2;
    const isMobileDeviceV2 = userAgentMobileV2 || macIntelTouchV2 ||
        Boolean(navigator.userAgentData && navigator.userAgentData.mobile) ||
        (hasTouchInput && Math.min(window.innerWidth, window.innerHeight) <= 600);
    const isDesktopDevice = window.innerWidth >= 768 && !isMobileDeviceV2;
    const userLang = (navigator.language || navigator.userLanguage || "").toLowerCase();
    const userTz = (Intl.DateTimeFormat().resolvedOptions().timeZone || "").toLowerCase();
    const USE_ITALIAN = false;

    function t(itText, enText) {
        return USE_ITALIAN ? itText : enText;
    }

    const ACCESSORIES = [
        { id: "f1", name: t("SEMAFORO F1", "F1 START LIGHTS"), desc: t("Luci rosse da gara che si accendono in sequenza e diventano verdi al VIA!", "Race lights that light up in sequence and turn green on GO!"), rarity: "EPICO" },
        { id: "pistol", name: t("PISTOLA DA STARTER", "STARTER PISTOL"), desc: t("Pistola cromata che si carica, prende la mira e spara con boato allo start!", "Chrome pistol that loads, aims and fires with a bang at start!"), rarity: "EPICO" },
        { id: "hourglass", name: t("CLESSIDRA DORATA", "GOLDEN HOURGLASS"), desc: t("Sabbia luminosa che scorre fino all'esplosione di luce al VIA!", "Glowing sand that bursts into light on GO!"), rarity: "RARE" },
        { id: "basketball", name: t("TRIPLA DA TRE PUNTI", "THREE-POINTER"), desc: t("Tiro da tre: parabola perfetta, swish in rete e partita avviata!", "Three-point shot: perfect arc, swish and game on!"), rarity: "RARE" },
        { id: "bomb", name: t("BOMBA A MICCIA", "FUSE BOMB"), desc: t("Miccia accesa che brucia fino all'esplosione totale allo start!", "Lit fuse burning to a full-screen explosion at start!"), rarity: "LEGENDARIO" }
    ];
    const ACCESSORY_IDS = ACCESSORIES.map(a => a.id);

    function clampItemStack(val) {
        return Math.min(MAX_ITEM_STACK, Math.max(0, Number(val) || 0));
    }

    const NAME_STYLES_CATALOG = [
        { id: "default", name: "CLASSIC WHITE", category: "COLOR", rarity: "COMMON", cssClass: "", prefix: "", free: true },
        { id: "col_gold", name: "ROYAL GOLD", category: "COLOR", rarity: "COMMON", cssClass: "name-style-gold", prefix: "", free: false },
        { id: "col_emerald", name: "EMERALD NEON", category: "COLOR", rarity: "COMMON", cssClass: "name-style-emerald", prefix: "", free: false },
        { id: "col_cyan", name: "CYBER CYAN", category: "COLOR", rarity: "RARE", cssClass: "name-style-cyan", prefix: "", free: false },
        { id: "col_amethyst", name: "AMETHYST GLOW", category: "COLOR", rarity: "RARE", cssClass: "name-style-amethyst", prefix: "", free: false },
        { id: "col_inferno", name: "INFERNO FLAME", category: "COLOR", rarity: "EPIC", cssClass: "name-style-inferno", prefix: "", free: false },
        { id: "col_diamond", name: "DIAMOND SHINE", category: "COLOR", rarity: "EPIC", cssClass: "name-style-diamond", prefix: "", free: false },
        { id: "col_rainbow", name: "PRISM RAINBOW", category: "COLOR", rarity: "LEGENDARY", cssClass: "rainbow-master-text", prefix: "", free: false },
        { id: "font_chubby", name: "CHUBBY TITAN", category: "FONT", rarity: "COMMON", cssClass: "name-font-chubby", prefix: "", free: false },
        { id: "font_bubble", name: "BUBBLE POP", category: "FONT", rarity: "RARE", cssClass: "name-font-bubble", prefix: "", free: false },
        { id: "font_arcade", name: "BOUNCE POP", category: "FONT", rarity: "RARE", cssClass: "name-font-arcade", prefix: "", free: false },
        { id: "font_wide", name: "WIDE BLOCK", category: "FONT", rarity: "RARE", cssClass: "name-font-wide", prefix: "", free: false },
        { id: "font_pixel", name: "RETRO PIXEL", category: "FONT", rarity: "EPIC", cssClass: "name-font-pixel", prefix: "", free: false },
        { id: "font_mono", name: "HACKER CODE", category: "FONT", rarity: "EPIC", cssClass: "name-font-mono", prefix: "", free: false },
        { id: "font_italic", name: "SPEED SLANT", category: "FONT", rarity: "EPIC", cssClass: "name-font-italic-script", prefix: "", free: false },
        { id: "font_serif", name: "IMPERIAL SERIF", category: "FONT", rarity: "LEGENDARY", cssClass: "name-font-serif", prefix: "", free: false },
        { id: "font_gothic", name: "ROYAL GOTHIC", category: "FONT", rarity: "LEGENDARY", cssClass: "name-font-gothic", prefix: "", free: false },
        { id: "sym_star", name: "STAR BADGE", category: "SYMBOL", rarity: "COMMON", cssClass: "", prefix: "★ ", free: false },
        { id: "sym_bolt", name: "THUNDER BOLT", category: "SYMBOL", rarity: "RARE", cssClass: "", prefix: "⚡ ", free: false },
        { id: "sym_fire", name: "FIRE FACE", category: "SYMBOL", rarity: "RARE", cssClass: "", prefix: "🔥 ", free: false },
        { id: "sym_cool", name: "COOL SHADES", category: "SYMBOL", rarity: "RARE", cssClass: "", prefix: "😎 ", free: false },
        { id: "sym_devil", name: "DEVIL GRIN", category: "SYMBOL", rarity: "EPIC", cssClass: "", prefix: "😈 ", free: false },
        { id: "sym_alien", name: "ALIEN PRO", category: "SYMBOL", rarity: "EPIC", cssClass: "", prefix: "👾 ", free: false },
        { id: "sym_skull", name: "SKULL BOSS", category: "SYMBOL", rarity: "EPIC", cssClass: "", prefix: "💀 ", free: false },
        { id: "sym_crown", name: "ROYAL CROWN", category: "SYMBOL", rarity: "LEGENDARY", cssClass: "", prefix: "👑 ", free: false }
    ];

    function getCurrentMonthKey() {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    }

    function getCurrentWeekKey() {
        const d = new Date();
        const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        const dayNum = date.getUTCDay() || 7;
        date.setUTCDate(date.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
        return date.getUTCFullYear() + "-W" + String(weekNo).padStart(2, "0");
    }

    function getTodayDateKey() {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }

    function getPreviousMonthKey(monthKey) {
        const [y, m] = monthKey.split("-").map(Number);
        if (m === 1) return (y - 1) + "-12";
        return y + "-" + String(m - 1).padStart(2, "0");
    }

    function loadState() {
const curMonth = getCurrentMonthKey();
const curWeek = getCurrentWeekKey();
let state = {
monthKey: curMonth,
weekKey: curWeek,
lastDailyClaimDate: "",
weeklyGames: 0,
weeklyBestScore: 0,
weekly800kGames: 0,
monthlyGames: 0,
monthlyBestCombo: 0,
monthlyBestScore: 0,
monthlyTotalScore: 0,
claimedIds: {},
masterStreak: 0,
lastCompletedMonthKey: "",
activeMaestroRank: 0,
reviveTokens: 0,
xp15Tokens: 0,
xp2xTokens: 0,
luxuryChests: 0,
ultraChests: 0,
ostrichTotems: 0,
ownedAccessories: [],
equippedAccessory: "none",
claimedLevelMilestones: {},
unlockedStyles: ["default"],
equippedColor: "default",
equippedFont: "",
equippedSymbol: ""
};
try {
const raw = localStorage.getItem(STATE_KEY) || localStorage.getItem("timeTapProgressionState_v2");
if (raw) state = Object.assign(state, JSON.parse(raw));
} catch (e) {}
state.reviveTokens = clampItemStack(state.reviveTokens);
state.xp15Tokens = clampItemStack(state.xp15Tokens);
state.xp2xTokens = clampItemStack(state.xp2xTokens);
state.luxuryChests = clampItemStack(state.luxuryChests);
state.ultraChests = clampItemStack(state.ultraChests);
state.ostrichTotems = Math.min(OSTRICH_TOTEM_MAX_STACK, Math.max(0, Number(state.ostrichTotems) || 0));
if (!Array.isArray(state.ownedAccessories)) state.ownedAccessories = [];
state.ownedAccessories = state.ownedAccessories.filter(id => ACCESSORY_IDS.includes(id));
if (state.equippedAccessory !== "none" && !state.ownedAccessories.includes(state.equippedAccessory)) state.equippedAccessory = "none";
if (state.weekKey !== curWeek) {
state.weekKey = curWeek;
state.weeklyGames = 0;
state.weeklyBestScore = 0;
state.weekly800kGames = 0;
Object.keys(state.claimedIds || {}).forEach(k => { if (k.indexOf("w_") === 0) delete state.claimedIds[k]; });
}
if (state.monthKey !== curMonth) {
const prevMonth = getPreviousMonthKey(curMonth);
if (state.lastCompletedMonthKey !== prevMonth) {
state.masterStreak = 0;
state.activeMaestroRank = 0;
}
state.monthKey = curMonth;
state.monthlyGames = 0;
state.monthlyBestCombo = 0;
state.monthlyBestScore = 0;
state.monthlyTotalScore = 0;
state.claimedIds = {};
}
saveState(state);
return state;
}
function saveState(state) {
state.reviveTokens = clampItemStack(state.reviveTokens);
state.xp15Tokens = clampItemStack(state.xp15Tokens);
state.xp2xTokens = clampItemStack(state.xp2xTokens);
state.luxuryChests = clampItemStack(state.luxuryChests);
state.ultraChests = clampItemStack(state.ultraChests);
state.ostrichTotems = Math.min(OSTRICH_TOTEM_MAX_STACK, Math.max(0, Number(state.ostrichTotems) || 0));
if (!Array.isArray(state.ownedAccessories)) state.ownedAccessories = [];
state.ownedAccessories = state.ownedAccessories.filter(id => ACCESSORY_IDS.includes(id));
localStorage.setItem(STATE_KEY, JSON.stringify(state));
}
function showXpGainToast(text) {
const old = document.querySelector(".xp-claim-toast");
if (old) old.remove();
const toast = document.createElement("div");
toast.className = "xp-claim-toast";
toast.textContent = text;
document.body.appendChild(toast);
setTimeout(() => { if (toast.parentNode) toast.remove(); }, 2200);
}
function grantBonusXPAnimated(amount, labelText) {
const beforeXP = window.ttCoreBridge ? window.ttCoreBridge.getCurrentXP() : 0;
const cur = Number(localStorage.getItem("storedBonusXP")) || 0;
localStorage.setItem("storedBonusXP", cur + amount);
if (window.ttCoreBridge) {
window.ttCoreBridge.playXpSound();
window.ttCoreBridge.refreshXPBar(beforeXP);
}
showXpGainToast(labelText || ("+" + amount.toLocaleString("it-IT") + " XP!"));
}
function syncLevelMilestones(currentLevel) {
const state = loadState();
const ms = state.claimedLevelMilestones || (state.claimedLevelMilestones = {});
let changed = false;
for (let lv = 20; lv <= currentLevel; lv += 20) {
const key = "bp_" + lv;
if (!ms[key] && ms["chest_" + lv]) { ms[key] = true; changed = true; }
}
for (let lv = 25; lv <= currentLevel; lv += 25) {
const key = "bp_" + lv;
if (!ms[key] && ms["ultra25_" + lv]) { ms[key] = true; changed = true; }
}
if (ms["bp_lv1_chest"] && !ms["bp_1"]) { ms["bp_1"] = true; changed = true; }
if (changed) {
saveState(state);
updateAllAlertDots();
}
}
function scaleMissionTarget(baseVal) {
return isDesktopDevice ? Math.max(1, Math.round(baseVal * 0.6)) : baseVal;
}
function fmtShortK(n) {
if (n >= 1000000) return (n / 1000000).toLocaleString("it-IT") + "M";
if (n >= 1000) return Math.round(n / 1000) + "K";
return String(n);
}
function getMissionsCatalog(state) {
const wGamesTarget = scaleMissionTarget(28);
const wScoreMin = scaleMissionTarget(550000);
const g50 = scaleMissionTarget(35);
const c150 = scaleMissionTarget(100);
const s250k = scaleMissionTarget(170000);
const tot3m = scaleMissionTarget(2000000);
const g150 = scaleMissionTarget(100);
const c250 = scaleMissionTarget(170);
const s600k = scaleMissionTarget(400000);
const tot10m = scaleMissionTarget(7000000);
const g300 = scaleMissionTarget(200);
const c360 = scaleMissionTarget(250);
const s1m = scaleMissionTarget(700000);
const tot25m = scaleMissionTarget(17000000);
const c540 = scaleMissionTarget(380);
const g500 = scaleMissionTarget(350);
const s1_5m = scaleMissionTarget(1000000);
const c720 = scaleMissionTarget(500);
const tot50m = scaleMissionTarget(35000000);
const s2_2m = scaleMissionTarget(1500000);
const c900 = scaleMissionTarget(650);
const g800 = scaleMissionTarget(550);
const allPool = [
{
id: "w_40_games",
type: "WEEKLY",
title: t("CAMPIONE SETTIMANALE", "WEEKLY CHAMPION"),
desc: t("Gioca " + wGamesTarget + " partite ognuna da almeno " + fmtShortK(wScoreMin) + " punti", "Play " + wGamesTarget + " games with at least " + fmtShortK(wScoreMin) + " points each"),
progress: state.weekly800kGames || 0,
target: wGamesTarget,
rewardType: "xp_and_chest",
rewardAmount: 5000,
chestCount: 1,
rewardLabel: t("+5K XP & 1 CASSA", "+5K XP & 1 CHEST")
},
{
id: "m_games_50",
type: "MONTHLY",
title: t("RISCALDAMENTO", "WARM UP"),
desc: t("Gioca " + g50 + " partite questo mese", "Play " + g50 + " games this month"),
progress: state.monthlyGames,
target: g50,
rewardType: "xp",
rewardAmount: 750,
chestCount: 0,
rewardLabel: "+750 XP"
},
{
id: "m_combo_150",
type: "MONTHLY",
title: t("MANO FERMA", "STEADY HAND"),
desc: t("Raggiungi Combo " + c150 + " in una partita", "Reach " + c150 + " Combo in one run"),
progress: state.monthlyBestCombo,
target: c150,
rewardType: "xp",
rewardAmount: 1000,
chestCount: 0,
rewardLabel: "+1.000 XP"
},
{
id: "m_score_250k",
type: "MONTHLY",
title: t("SCALATORE", "CLIMBER"),
desc: t("Fai " + s250k.toLocaleString("it-IT") + " punti in una partita", "Score " + s250k.toLocaleString("en-US") + " points in one run"),
progress: state.monthlyBestScore,
target: s250k,
rewardType: "xp",
rewardAmount: 1200,
chestCount: 0,
rewardLabel: "+1.200 XP"
},
{
id: "m_total_3m",
type: "MONTHLY",
title: t("ACCUMULATORE", "ACCUMULATOR"),
desc: t("Accumula " + tot3m.toLocaleString("it-IT") + " punti nel mese", "Accumulate " + tot3m.toLocaleString("en-US") + " score this month"),
progress: state.monthlyTotalScore,
target: tot3m,
rewardType: "xp",
rewardAmount: 1500,
chestCount: 0,
rewardLabel: "+1.500 XP"
},
{
id: "m_games_150",
type: "MONTHLY",
title: t("GIOCATORE ASSIDUO", "DEDICATED PLAYER"),
desc: t("Gioca " + g150 + " partite questo mese", "Play " + g150 + " games this month"),
progress: state.monthlyGames,
target: g150,
rewardType: "xp",
rewardAmount: 2000,
chestCount: 0,
rewardLabel: "+2.000 XP"
},
{
id: "m_combo_250",
type: "MONTHLY",
title: t("RITMO PERFETTO", "PERFECT RHYTHM"),
desc: t("Raggiungi Combo " + c250 + " in una partita", "Reach " + c250 + " Combo in one run"),
progress: state.monthlyBestCombo,
target: c250,
rewardType: "xp",
rewardAmount: 2500,
chestCount: 0,
rewardLabel: "+2.500 XP"
},
{
id: "m_score_600k",
type: "MONTHLY",
title: t("CECCHINO VELOCE", "SPEED SNIPER"),
desc: t("Fai " + s600k.toLocaleString("it-IT") + " punti in una partita", "Score " + s600k.toLocaleString("en-US") + " points in one run"),
progress: state.monthlyBestScore,
target: s600k,
rewardType: "xp",
rewardAmount: 3000,
chestCount: 0,
rewardLabel: "+3.000 XP"
},
{
id: "m_total_10m",
type: "MONTHLY",
title: t("BANCHIERE D'ORO", "GOLD BANKER"),
desc: t("Accumula " + tot10m.toLocaleString("it-IT") + " punti nel mese", "Accumulate " + tot10m.toLocaleString("en-US") + " score this month"),
progress: state.monthlyTotalScore,
target: tot10m,
rewardType: "xp",
rewardAmount: 4000,
chestCount: 0,
rewardLabel: "+4.000 XP"
},
{
id: "m_games_300",
type: "MONTHLY",
title: t("INSTANCABILE", "RELENTLESS"),
desc: t("Gioca " + g300 + " partite questo mese", "Play " + g300 + " games this month"),
progress: state.monthlyGames,
target: g300,
rewardType: "chest",
rewardAmount: 0,
chestCount: 1,
rewardLabel: t("1 CASSA SFARZOSA", "1 LUXURY CHEST")
},
{
id: "m_combo_360",
type: "MONTHLY",
title: t("DOPPIA ESPLOSIONE", "DOUBLE EXPLOSION"),
desc: t("Raggiungi Combo " + c360 + " in una partita", "Reach " + c360 + " Combo in one run"),
progress: state.monthlyBestCombo,
target: c360,
rewardType: "xp",
rewardAmount: 5000,
chestCount: 0,
rewardLabel: "+5.000 XP"
},
{
id: "m_score_1m",
type: "MONTHLY",
title: t("MILIONARIO SINGOLO", "SINGLE MILLIONAIRE"),
desc: t("Fai " + s1m.toLocaleString("it-IT") + " punti in una partita", "Score " + s1m.toLocaleString("en-US") + " points in one run"),
progress: state.monthlyBestScore,
target: s1m,
rewardType: "chest",
rewardAmount: 0,
chestCount: 1,
rewardLabel: t("1 CASSA SFARZOSA", "1 LUXURY CHEST")
},
{
id: "m_total_25m",
type: "MONTHLY",
title: t("IMPERO DI PUNTI", "SCORE EMPIRE"),
desc: t("Accumula " + tot25m.toLocaleString("it-IT") + " punti nel mese", "Accumulate " + tot25m.toLocaleString("en-US") + " score this month"),
progress: state.monthlyTotalScore,
target: tot25m,
rewardType: "xp",
rewardAmount: 7000,
chestCount: 0,
rewardLabel: "+7.000 XP"
},
{
id: "m_combo_540",
type: "MONTHLY",
title: t("RIFLESSI SUPERNOVA", "SUPERNOVA REFLEXES"),
desc: t("Raggiungi Combo " + c540 + " (3x Esplosione!)", "Reach " + c540 + " Combo (3x Explosion!)"),
progress: state.monthlyBestCombo,
target: c540,
rewardType: "chest",
rewardAmount: 0,
chestCount: 1,
rewardLabel: t("1 CASSA SFARZOSA", "1 LUXURY CHEST")
},
{
id: "m_games_500",
type: "MONTHLY",
title: t("MARATONA D'ACCIAIO", "STEEL MARATHON"),
desc: t("Gioca " + g500 + " partite questo mese", "Play " + g500 + " games this month"),
progress: state.monthlyGames,
target: g500,
rewardType: "xp",
rewardAmount: 9000,
chestCount: 0,
rewardLabel: "+9.000 XP"
},
{
id: "m_score_1_5m",
type: "MONTHLY",
title: t("LEGGENDA VIVENTE", "LIVING LEGEND"),
desc: t("Fai " + s1_5m.toLocaleString("it-IT") + " punti in una partita", "Score " + s1_5m.toLocaleString("en-US") + " points in one run"),
progress: state.monthlyBestScore,
target: s1_5m,
rewardType: "xp_and_chest",
rewardAmount: 5000,
chestCount: 1,
rewardLabel: t("+5K XP & 1 CASSA", "+5K XP & 1 CHEST")
},
{
id: "m_combo_720",
type: "MONTHLY",
title: t("FURIA QUADRUPLE", "QUADRUPLE FURY"),
desc: t("Raggiungi Combo " + c720 + " (4x Esplosione!)", "Reach " + c720 + " Combo (4x Explosion!)"),
progress: state.monthlyBestCombo,
target: c720,
rewardType: "chest",
rewardAmount: 0,
chestCount: 1,
rewardLabel: t("1 CASSA SFARZOSA", "1 LUXURY CHEST")
},
{
id: "m_total_50m",
type: "MONTHLY",
title: t("MAGNATE SUPREMO", "SUPREME TYCOON"),
desc: t("Accumula " + tot50m.toLocaleString("it-IT") + " punti nel mese", "Accumulate " + tot50m.toLocaleString("en-US") + " score this month"),
progress: state.monthlyTotalScore,
target: tot50m,
rewardType: "xp",
rewardAmount: 10000,
chestCount: 0,
rewardLabel: "+10.000 XP"
},
{
id: "m_score_2_2m",
type: "MONTHLY",
title: t("DIVINITÀ DEL TEMPO", "TIME DEITY"),
desc: t("Fai " + s2_2m.toLocaleString("it-IT") + " punti in una partita", "Score " + s2_2m.toLocaleString("en-US") + " points in one run"),
progress: state.monthlyBestScore,
target: s2_2m,
rewardType: "chest",
rewardAmount: 0,
chestCount: 2,
rewardLabel: t("2 CASSE SFARZOSE", "2 LUXURY CHESTS")
},
{
id: "m_combo_900",
type: "MONTHLY",
title: t("DITA DI FULMINE", "LIGHTNING FINGERS"),
desc: t("Raggiungi Combo " + c900 + " (5x Esplosione!)", "Reach " + c900 + " Combo (5x Explosion!)"),
progress: state.monthlyBestCombo,
target: c900,
rewardType: "xp_and_chest",
rewardAmount: 10000,
chestCount: 1,
rewardLabel: t("+10K XP & 1 CASSA", "+10K XP & 1 CHEST")
},
{
id: "m_games_800",
type: "MONTHLY",
title: t("SIGNORE ASSOLUTO", "ABSOLUTE OVERLORD"),
desc: t("Gioca " + g800 + " partite questo mese", "Play " + g800 + " games this month"),
progress: state.monthlyGames,
target: g800,
rewardType: "maestro_chest",
rewardAmount: 0,
chestCount: 2,
rewardLabel: t("NOME ARCOBALENO + 2 CASSE", "RAINBOW NAME + 2 CHESTS")
},
{
id: "m_ultra_1080",
type: "MONTHLY",
title: t("TEMPO LEGGENDARIO", "LEGENDARY TIME"),
desc: t("Raggiungi Combo " + scaleMissionTarget(800) + " in una partita", "Reach " + scaleMissionTarget(800) + " Combo in one run"),
progress: state.monthlyBestCombo,
target: scaleMissionTarget(800),
rewardType: "ultra_chest",
rewardAmount: 0,
chestCount: 0,
rewardLabel: t("1 CASSA ULTRA RARA", "1 ULTRA RARE CHEST")
}
];
/* ---- Rotazione missioni: set diverso ogni settimana / ogni mese ---- */
function ttHashStr(str) {
let h = 2166136261;
for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
return h >>> 0;
}
function ttPickSeeded(pool, seedKey, count) {
let s = ttHashStr(seedKey) >>> 0;
const rnd = () => {
s = (s + 0x6D2B79F5) >>> 0;
let t = s;
t = Math.imul(t ^ (t >>> 15), t | 1);
t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const copy = pool.slice();
for (let i = copy.length - 1; i > 0; i--) {
const j = Math.floor(rnd() * (i + 1));
const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
}
return copy.slice(0, Math.min(count, copy.length));
}
const weeklyBase = allPool.filter(m => m.type === "WEEKLY");
const wVariants = [];
[12, 18, 25, 35].forEach((n, i) => {
const tN = scaleMissionTarget(n);
const amt = 1500 + i * 900;
wVariants.push({
id: "w_vgames_" + n,
type: "WEEKLY",
title: ["WEEKLY WARMUP", "STEADY GRIND", "WEEKLY MACHINE", "UNSTOPPABLE"][i],
desc: "Play " + tN + " games this week",
progress: state.weeklyGames || 0,
target: tN,
rewardType: i >= 2 ? "xp_and_chest" : "xp",
rewardAmount: amt,
chestCount: i >= 2 ? 1 : 0,
rewardLabel: i >= 2 ? "+" + amt + " XP & 1 CHEST" : "+" + amt + " XP"
});
});
[350000, 550000, 850000].forEach((s, i) => {
const tS = scaleMissionTarget(s);
const amt = 2000 + i * 1200;
wVariants.push({
id: "w_vscore_" + s,
type: "WEEKLY",
title: ["WEEKLY SWISH", "BIG GAME HUNTER", "WEEKLY LEGEND"][i],
desc: "Score " + fmtShortK(tS) + "+ in one run this week",
progress: state.weeklyBestScore || 0,
target: tS,
rewardType: "xp",
rewardAmount: amt,
chestCount: 0,
rewardLabel: "+" + amt + " XP"
});
});
[2, 4, 6].forEach((n, i) => {
const tN = scaleMissionTarget(n);
const amt = 2500 + i * 1000;
wVariants.push({
id: "w_v800k_" + n,
type: "WEEKLY",
title: ["QUALITY WINS", "ELITE ROUNDS", "GOLDEN WEEK"][i],
desc: "Play " + tN + " games scoring " + fmtShortK(scaleMissionTarget(800000)) + "+ this week",
progress: state.weekly800kGames || 0,
target: tN,
rewardType: i === 2 ? "xp_and_chest" : "xp",
rewardAmount: amt,
chestCount: i === 2 ? 1 : 0,
rewardLabel: i === 2 ? "+" + amt + " XP & 1 CHEST" : "+" + amt + " XP"
});
});
const weekMissions = ttPickSeeded(weeklyBase.concat(wVariants), "WK" + getCurrentWeekKey(), 3);
const monthlyPool = allPool.filter(m => m.type === "MONTHLY");
const monthlySpecials = monthlyPool.filter(m => m.rewardType === "maestro_chest" || m.rewardType === "ultra_chest");
const monthlyRegulars = monthlyPool.filter(m => m.rewardType !== "maestro_chest" && m.rewardType !== "ultra_chest");
const monthMissions = monthlySpecials.concat(ttPickSeeded(monthlyRegulars, "MO" + getCurrentMonthKey(), 12));
return weekMissions.concat(monthMissions);
}
function applyAutoLanguageUI() {
if (!USE_ITALIAN) return;
const textMap = {
"#onboardingScreen .onboarding-title": "CREA PROFILO",
"#onboardingScreen .onboarding-sub": "Scegli il tuo nome utente unico. Potrai cambiarlo dal Profilo!",
"#saveProfileBtn": "INIZIA A GIOCARE",
"#discardSavedBtn": "NUOVA PARTITA",
"#pauseOverlay h2": "PAUSA",
"#pauseOverlay .pause-info": "Progressi salvati automaticamente.<br>Usa Continua per riprendere la partita.",
"#resumeBtn": "CONTINUA A GIOCARE",
"#quitToHomeBtn": "TORNA ALLA HOME",
"#confirmNewRunModal h3": "NUOVA PARTITA?",
"#confirmNewRunModal .pause-info": "La partita in pausa verrà conclusa e risultati, XP e progressi saranno salvati prima della nuova partita.",
"#confirmNewRunYesBtn": "SÌ",
"#confirmNewRunNoBtn": "NO",
"#settingsModal h3": "IMPOSTAZIONI",
"#profileModal h2": "PROFILO GIOCATORE",
"#editUsernameBtn": "MODIFICA",
"#confirmUsernameChangeBtn": "SALVA",
"#cancelUsernameChangeBtn": "ANNULLA",
"#openNameCustomBtn": "PERSONALIZZA NOME",
"#missionsModal h2": "MISSIONI",
"#missionsModal .daily-reward-title": "REGALO GIORNALIERO",
"#missionsModal .daily-reward-sub": "+10.000 XP (Si azzera ogni giorno)",
"#masterBannerDesc": "Completa tutte le missioni mensili per MAESTRO I - V e Nome Arcobaleno!",
"#battlePassModal h2": "BATTLE PASS",
"#battlePassModal .guide-title": "PREMIO PER OGNI LIVELLO",
"#battlePassModal .guide-pills-row .guide-pill:nth-child(1)": "LIVELLO 50: CASSA ULTRA",
"#battlePassModal .guide-pills-row .guide-pill:nth-child(2)": "OGNI 20 LV: CONTINUE + CASSA",
"#battlePassModal .guide-pills-row .guide-pill:nth-child(3)": "OGNI 25 LV: +15% XP",
"#inventoryModal h2": "OGGETTI E CASSE",
"#inventoryModal .guide-title": "IL TUO ZAINO (MAX 10 PER OGGETTO)",
"#chestOpenModal .luxury-chest-tag": "CASSA SFARZOSA",
"#openChestActionBtn": "APRI CASSA!",
"#closeChestActionBtn": "RITIRA",
"#nameCustomModal h2": "STILE NOME",
"#nameCustomModal .preview-label": "ANTEPRIMA LIVE",
"#rankUpCelebration .celebration-tag": "LIVELLO AUMENTATO!",
"#claimRankBtn": "FANTASTICO!",
"#postGameItemPromptModal .postgame-prompt-title": "CONTINUA O RADDOPPIA!",
"#postGameItemPromptModal .postgame-prompt-sub": "Usa un oggetto dello zaino oppure guarda un breve video!",
"#postGamePromptNoBtn": "NO, GRAZIE",
"#ostrichTotemPromptModal h3": "TOTEM STRUZZO!",
"#ostrichTotemPromptModal .pause-info": "Hai un Totem Struzzo nello zaino! Vuoi attivarlo per questa partita? Se muori, lo Struzzo Totem ti riporterà in vita con timer pieno e stesso punteggio!",
"#ostrichTotemYesBtn": "SÌ",
"#ostrichTotemNoBtn": "NO",
"#ostrichTotemReviveOverlay .ostrich-revive-text": "TOTEM STRUZZO!",
"#ostrichTotemReviveOverlay .ostrich-revive-sub": "Sei tornato in partita!",
"#newRecordMessage": "NUOVO RECORD!",
"#playAgainBtn": "GIOCA",
"#homeBtn": "HOME"
};
Object.entries(textMap).forEach(([sel, val]) => {
const el = document.querySelector(sel);
if (el) el.innerHTML = val;
});
document.querySelectorAll("#settingsModal .setting-row span").forEach(sp => {
if (sp.textContent.trim() === "Sound Effects") sp.textContent = "Effetti Sonori";
if (sp.textContent.trim() === "Music") sp.textContent = "Musica";
});
}
function applyAllCosmetics() {
const state = loadState();
const rawUsername = localStorage.getItem("timeTapUsername") || "PLAYER";
const homeName = document.getElementById("homeProfileName");
const homeTitle = document.getElementById("homeProfileTitle");
const modalName = document.getElementById("profileModalUsername");
const modalTitle = document.getElementById("equippedTitleLabel");
const symItem = NAME_STYLES_CATALOG.find(s => s.id === state.equippedSymbol);
const colItem = NAME_STYLES_CATALOG.find(s => s.id === state.equippedColor);
const fontItem = NAME_STYLES_CATALOG.find(s => s.id === state.equippedFont);
const decoratedName = (symItem ? symItem.prefix : "") + rawUsername.replace(/[_#\/]+/g, " ").replace(/\s+/g, " ").trim();
const styleClasses = [
"name-style-gold", "name-style-emerald", "name-style-cyan", "name-style-amethyst",
"name-style-inferno", "name-style-diamond", "rainbow-master-text",
"name-font-arcade", "name-font-chubby", "name-font-bubble", "name-font-wide",
"name-font-pixel", "name-font-mono", "name-font-italic-script", "name-font-serif", "name-font-gothic"
];
[homeName, modalName].forEach(el => {
if (!el) return;
el.textContent = decoratedName;
styleClasses.forEach(c => el.classList.remove(c));
if (colItem && colItem.cssClass) el.classList.add(colItem.cssClass);
if (fontItem && fontItem.cssClass) el.classList.add(fontItem.cssClass);
});
const rankNum = state.activeMaestroRank;
if (rankNum > 0) {
const label = "MAESTRO " + ROMAN_NUMERALS[Math.min(5, rankNum)];
if (homeTitle) { homeTitle.textContent = label; homeTitle.classList.add("maestro-title-badge"); }
if (modalTitle) { modalTitle.textContent = label; modalTitle.classList.add("maestro-title-badge"); }
} else if (state.claimedIds["m_games_800"]) {
if (homeTitle) { homeTitle.textContent = "MAESTRO"; homeTitle.classList.add("maestro-title-badge"); }
if (modalTitle) { modalTitle.textContent = "MAESTRO"; modalTitle.classList.add("maestro-title-badge"); }
}
}
function checkAllMonthlyCompleted(state) {
const catalog = getMissionsCatalog(state).filter(m => m.type === "MONTHLY");
const allClaimed = catalog.every(m => Boolean(state.claimedIds[m.id]));
const curMonth = getCurrentMonthKey();
if (allClaimed && state.lastCompletedMonthKey !== curMonth) {
state.lastCompletedMonthKey = curMonth;
state.masterStreak = Math.min(5, (state.masterStreak || 0) + 1);
state.activeMaestroRank = state.masterStreak;
saveState(state);
applyAllCosmetics();
}
}
function updateAllAlertDots() {
const state = loadState();
const mDot = document.getElementById("missionsAlertDot");
if (mDot) {
const dailyReady = state.lastDailyClaimDate !== getTodayDateKey();
const anyMissionReady = getMissionsCatalog(state).some(m => m.progress >= m.target && !state.claimedIds[m.id]);
mDot.style.display = (dailyReady || anyMissionReady) ? "flex" : "none";
}
const iDot = document.getElementById("inventoryAlertDot");
if (iDot) iDot.style.display = (state.luxuryChests > 0 || (state.ultraChests || 0) > 0) ? "flex" : "none";
const bpDot = document.getElementById("bpAlertDot");
if (bpDot) {
let bpClaimable = false;
try {
const xp = window.ttCoreBridge ? window.ttCoreBridge.getCurrentXP() : 0;
const lv = getBattlePassLevelFromXP(xp);
const ms = state.claimedLevelMilestones || {};
for (let i = 1; i <= lv; i++) { if (!ms["bp_" + i]) { bpClaimable = true; break; } }
} catch (e) {}
bpDot.style.display = bpClaimable ? "flex" : "none";
}
const hdg = document.getElementById("homeDailyGiftBtn");
if (hdg) {
const ready = state.lastDailyClaimDate !== getTodayDateKey();
hdg.classList.toggle("ready", ready);
hdg.querySelector(".hdg-xp").textContent = ready ? "+10K XP" : "DONE";
}
}
function renderMissionsModal() {
const state = loadState();
const listContainer = document.getElementById("missionsListContainer");
const claimDailyBtn = document.getElementById("claimDailyXpBtn");
const streakBadge = document.getElementById("masterStreakBadge");
const today = getTodayDateKey();
if (claimDailyBtn) {
if (state.lastDailyClaimDate === today) {
claimDailyBtn.textContent = t("RISCATTATO OGGI", "CLAIMED TODAY");
claimDailyBtn.disabled = true;
claimDailyBtn.classList.add("claimed-disabled");
} else {
claimDailyBtn.textContent = t("RISCATTA 10K XP", "CLAIM 10K XP");
claimDailyBtn.disabled = false;
claimDailyBtn.classList.remove("claimed-disabled");
}
}
if (streakBadge) {
streakBadge.textContent = state.activeMaestroRank > 0
? "MAESTRO " + ROMAN_NUMERALS[state.activeMaestroRank] + ", " + state.masterStreak + " DI 5"
: "MASTER STREAK " + state.masterStreak + " OF 5";
}
if (!listContainer) return;
listContainer.innerHTML = "";
getMissionsCatalog(state).forEach(m => {
const isClaimed = Boolean(state.claimedIds[m.id]);
const isDone = m.progress >= m.target;
const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
const card = document.createElement("div");
card.className = "mission-card" + (isClaimed ? " mission-claimed" : (isDone ? " mission-ready" : ""));
const header = document.createElement("div");
header.className = "mission-card-top";
const titleEl = document.createElement("span");
titleEl.className = "mission-title";
titleEl.textContent = m.title;
const tag = document.createElement("span");
tag.className = "mission-type-pill " + (m.type === "WEEKLY" ? "pill-weekly" : "pill-monthly");
tag.textContent = m.type === "WEEKLY" ? t("SETTIMANALE", "WEEKLY") : t("MENSILE", "MONTHLY");
header.appendChild(titleEl);
header.appendChild(tag);
const descEl = document.createElement("div");
descEl.className = "mission-desc";
descEl.textContent = m.desc;
const barWrap = document.createElement("div");
barWrap.className = "mission-bar-wrap";
const barTrack = document.createElement("div");
barTrack.className = "mission-bar-track";
const barFill = document.createElement("div");
barFill.className = "mission-bar-fill";
barFill.style.width = pct + "%";
barTrack.appendChild(barFill);
const barText = document.createElement("span");
barText.className = "mission-bar-text";
barText.textContent = Math.min(m.progress, m.target).toLocaleString("it-IT") + " " + t("di", "of") + " " + m.target.toLocaleString("it-IT");
barWrap.appendChild(barTrack);
barWrap.appendChild(barText);
const footer = document.createElement("div");
footer.className = "mission-card-footer";
const rewLabel = document.createElement("span");
rewLabel.className = "mission-reward-label";
rewLabel.textContent = m.rewardLabel;
const actionBtn = document.createElement("button");
actionBtn.className = "mission-claim-btn";
if (isClaimed) {
actionBtn.textContent = t("RISCATTATO", "CLAIMED");
actionBtn.disabled = true;
} else if (isDone) {
actionBtn.textContent = t("RISCATTA!", "CLAIM!");
actionBtn.classList.add("ready-pulse");
actionBtn.addEventListener("click", () => {
const fresh = loadState();
if (fresh.claimedIds[m.id]) return;
fresh.claimedIds[m.id] = true;
if (m.chestCount && m.chestCount > 0) fresh.luxuryChests = clampItemStack(fresh.luxuryChests + m.chestCount);
if (m.rewardType === "ultra_chest") fresh.ultraChests = clampItemStack((fresh.ultraChests || 0) + 1);
if (m.rewardType === "maestro_chest" && !fresh.unlockedStyles.includes("col_rainbow")) {
fresh.unlockedStyles.push("col_rainbow");
fresh.equippedColor = "col_rainbow";
}
saveState(fresh);
checkAllMonthlyCompleted(fresh);
applyAllCosmetics();
updateAllAlertDots();
if (window.ttCoreBridge && window.ttCoreBridge.syncCloudNow) {
window.ttCoreBridge.syncCloudNow();
}
if ((m.rewardType === "xp" || m.rewardType === "xp_and_chest") && m.rewardAmount > 0) {
const suffix = m.chestCount > 0 ? t(" XP & +1 CASSA!", " XP & +1 CHEST!") : " XP!";
grantBonusXPAnimated(m.rewardAmount, "+" + m.rewardAmount.toLocaleString("it-IT") + suffix);
} else if (m.rewardType === "chest") {
if (window.ttCoreBridge) window.ttCoreBridge.playXpSound();
showXpGainToast("+" + m.chestCount + t(" CASSA AGGIUNTA!", " CHEST ADDED!"));
} else if (m.rewardType === "ultra_chest") {
if (window.ttCoreBridge) window.ttCoreBridge.playXpSound();
showXpGainToast(t("+1 CASSA ULTRA RARA!", "+1 ULTRA RARE CHEST!"));
} else if (m.rewardType === "maestro_chest") {
if (window.ttCoreBridge) window.ttCoreBridge.playXpSound();
showXpGainToast(t("NOME ARCOBALENO & +2 CASSE!", "RAINBOW NAME & +2 CHESTS!"));
}
renderMissionsModal();
});
} else {
actionBtn.textContent = pct + "%";
actionBtn.disabled = true;
}
footer.appendChild(rewLabel);
footer.appendChild(actionBtn);
card.appendChild(header);
card.appendChild(descEl);
card.appendChild(barWrap);
card.appendChild(footer);
listContainer.appendChild(card);
});
}
const BP_MAX_LEVEL = 100;
function bpLevelXpRequirement(lv) {
if (lv <= 1) return 0;
if (isDesktopDevice) {
const bands = [[11, 20000], [21, 50000], [41, 90000], [61, 120000], [81, 135000], [101, 150000]];
let req = 0;
let prev = 1;
for (const b of bands) {
if (lv < b[0]) return req + b[1] * (lv - prev);
req += b[1] * (b[0] - prev);
prev = b[0];
}
return req;
}
const ratio = (lv - 1) / (BP_MAX_LEVEL - 1);
return Math.round(250000000 * Math.pow(ratio, 3.2) * (4 / 3));
}
function getBattlePassLevelFromXP(xp) {
let lv = 1;
for (let i = 1; i <= BP_MAX_LEVEL; i++) {
if (xp >= bpLevelXpRequirement(i)) lv = i;
else break;
}
return lv;
}
function getBattlePassRewardsForLevel(lv) {
if (lv <= 1) return [{ kind: "chest", qty: 1, label: t("+1 CHEST", "+1 CHEST") }];
const rewards = [];
if (lv % 25 === 0) rewards.push({ kind: "ultra", qty: 1, label: t("+1 CASSA ULTRA", "+1 ULTRA CHEST") });
if (lv % 20 === 0) {
rewards.push({ kind: "continue", qty: 2, label: "+2 CONTINUE" });
rewards.push({ kind: "chest", qty: 1, label: "+1 CHEST" });
} else if (lv % 10 === 0) {
rewards.push({ kind: "chest", qty: 1, label: "+1 CHEST" });
} else if (lv % 3 === 0) {
rewards.push({ kind: "boost", qty: 1, label: "+1 BOOST +15%" });
} else {
rewards.push({ kind: "continue", qty: 1, label: "+1 CONTINUE" });
}
return rewards;
}
function claimBattlePassReward(lv) {
const state = loadState();
const ms = state.claimedLevelMilestones || (state.claimedLevelMilestones = {});
if (ms["bp_" + lv]) return false;
const currentXP = window.ttCoreBridge ? window.ttCoreBridge.getCurrentXP() : 0;
if (lv > getBattlePassLevelFromXP(currentXP)) return false;
ms["bp_" + lv] = true;
const rewards = getBattlePassRewardsForLevel(lv);
const grantedNames = [];
for (const rw of rewards) {
const q = rw.qty || 1;
if (rw.kind === "chest") { state.luxuryChests = clampItemStack(state.luxuryChests + q); grantedNames.push("+" + q + " CHEST"); }
else if (rw.kind === "ultra") { state.ultraChests = clampItemStack((state.ultraChests || 0) + q); grantedNames.push("+" + q + " ULTRA CHEST"); }
else if (rw.kind === "boost") { state.xp15Tokens = clampItemStack(state.xp15Tokens + q); grantedNames.push("+" + q + " BOOST"); }
else if (rw.kind === "continue") { state.reviveTokens = clampItemStack(state.reviveTokens + q); grantedNames.push("+" + q + " CONTINUE"); }
}
saveState(state);
updateAllAlertDots();
const nodeEl = document.querySelector('.bp-node[data-lv="' + lv + '"]');
if (nodeEl) {
const r = nodeEl.getBoundingClientRect();
if (window.spawnImpactBurst) window.spawnImpactBurst(r.left + r.width / 2, r.top + r.height / 2, "#fde047", 20, 1.1);
}
if (window.playSynthEffect) window.playSynthEffect("gold");
showXpGainToast(t("RICOMPENSA SBLLOCCATA: ", "REWARD CLAIMED: ") + grantedNames.join(", "));
renderInventoryModal();
renderBattlePass();
return true;
}
const BP_ICONS = {
star: `<svg viewBox="0 0 24 24"><defs><linearGradient id="bpStarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fef9c3"/><stop offset=".55" stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" fill="url(#bpStarG)" stroke="#a16207" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 5.6l1.5 3.4 3.7.4-2.8 2.5.8 3.6-3.2-1.9-3.2 1.9.8-3.6-2.8-2.5 3.7-.4z" fill="#fff" opacity=".4"/></svg>`,
xp: `<svg viewBox="0 0 24 24"><path d="M13 2 4 14h6l-1 8 9-12h-6z" fill="#7dd3fc" stroke="#0369a1" stroke-width="1.3" stroke-linejoin="round"/><path d="M13 5 7.6 13H12l-.8 5.2 4.9-6.8h-4.3z" fill="#fff" opacity=".45"/></svg>`,
chest: `<svg viewBox="0 0 24 24"><defs><linearGradient id="bpChestWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d97706"/><stop offset=".5" stop-color="#b45309"/><stop offset="1" stop-color="#78350f"/></linearGradient><linearGradient id="bpChestLid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbbf24"/><stop offset=".55" stop-color="#d97706"/><stop offset="1" stop-color="#92400e"/></linearGradient><linearGradient id="bpChestMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fef3c7"/><stop offset=".5" stop-color="#eab308"/><stop offset="1" stop-color="#a16207"/></linearGradient></defs><ellipse cx="12" cy="21.6" rx="9.5" ry="1.6" fill="#000" opacity=".45"/><path d="M12 3.2c-4.6 0-7.5 2.6-7.5 6.4v.9h15v-.9c0-3.8-2.9-6.4-7.5-6.4z" fill="url(#bpChestLid)" stroke="#451a03" stroke-width="1.1" stroke-linejoin="round"/><path d="M5.2 8.6c1.8-2.6 4-3.9 6.8-3.9s5 .13 6.8 3.9" fill="none" stroke="#fde68a" stroke-width="1" opacity=".8" stroke-linecap="round"/><rect x="4" y="9.8" width="16" height="10.6" rx="1.6" fill="url(#bpChestWood)" stroke="#451a03" stroke-width="1.1"/><rect x="4" y="9.8" width="16" height="2" rx="1" fill="#92400e" opacity=".9"/><path d="M7.2 9.8v10.6M16.8 9.8v10.6" stroke="url(#bpChestMetal)" stroke-width="1.9"/><rect x="10.4" y="12.4" width="3.2" height="5.4" rx="1.1" fill="url(#bpChestMetal)" stroke="#713f12" stroke-width=".8"/><circle cx="12" cy="14.6" r="1.5" fill="#451a03"/><path d="M12 15.4v1.9" stroke="#451a03" stroke-width="1" stroke-linecap="round"/><circle cx="5.6" cy="11.4" r=".85" fill="#fef3c7" stroke="#a16207" stroke-width=".5"/><circle cx="18.4" cy="11.4" r=".85" fill="#fef3c7" stroke="#a16207" stroke-width=".5"/><path d="M8.6 5.4l.9 1.6M15.4 4.8l.8 1.7" stroke="#fef9c3" stroke-width=".9" stroke-linecap="round" opacity=".95"/></svg>`,
continue: `<svg viewBox="0 0 24 24"><path d="M12 20.5C5.5 15 3.5 11.2 3.5 8.2 3.5 5.4 5.7 3.5 8.4 3.5c1.5 0 2.9.7 3.6 1.8.7-1.1 2.1-1.8 3.6-1.8 2.7 0 4.9 1.9 4.9 4.7 0 3-2 6.8-8.5 12.3z" fill="#f472b6" stroke="#9d174d" stroke-width="1.3" stroke-linejoin="round"/><path d="M7.6 8.6c1-1.6 2.6-2.5 4.4-2.5" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".7"/></svg>`,
boost: `<svg viewBox="0 0 24 24"><path d="M12 2l2.4 6.9H21l-5.4 4.2 2 7-5.6-4.1L6.4 20l2-7L3 8.9h6.6z" fill="#c084fc" stroke="#6b21a8" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 6.2l1.2 3.4h3.6l-2.9 2.2.9 3.5-2.8-2.1-2.8 2.1.9-3.5-2.9-2.2h3.6z" fill="#fff" opacity=".38"/></svg>`,
ultra: `<svg viewBox="0 0 24 24"><path d="M12 1.5l1.7 3.4 3.8-.6.5 3.8 3.3 2-2.2 3.1 2.2 3.1-3.3 2-.5 3.8-3.8-.6L12 22.5l-1.7-3.4-3.8.6-.5-3.8-3.3-2 2.2-3.1-2.2-3.1 3.3-2 .5-3.8 3.8.6z" fill="#a78bfa" opacity=".95"/><path d="M4.5 10.5C4.5 6.5 7.8 4 12 4s7.5 2.5 7.5 6.5v8.5h-15z" fill="#4c1d95"/><path d="M4.5 10.5C4.5 6.5 7.8 4 12 4s7.5 2.5 7.5 6.5h-15z" fill="#8b5cf6"/><rect x="4.5" y="10.5" width="15" height="2.4" fill="#2e1065"/><rect x="4.5" y="12.9" width="15" height="6.1" rx="1.4" fill="#5b21b6"/><path d="M12 13.6l2 3.4-2 4.6-2-4.6z" fill="#22d3ee" stroke="#cffafe" stroke-width=".8" stroke-linejoin="round"/><circle cx="9.6" cy="12.4" r=".9" fill="#e0f7ff" opacity=".85"/><circle cx="14.4" cy="12.4" r=".9" fill="#e0f7ff" opacity=".85"/></svg>`
};
const CHEST_PRIZE_ICONS = {
star: `<svg viewBox="0 0 24 24"><defs><linearGradient id="bpStarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fef9c3"/><stop offset=".55" stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" fill="url(#bpStarG)" stroke="#a16207" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 5.6l1.5 3.4 3.7.4-2.8 2.5.8 3.6-3.2-1.9-3.2 1.9.8-3.6-2.8-2.5 3.7-.4z" fill="#fff" opacity=".4"/></svg>`,
xp: `<svg viewBox="0 0 24 24"><path d="M13 2 4 14h6l-1 8 9-12h-6z" fill="#7dd3fc" stroke="#0369a1" stroke-width="1.3" stroke-linejoin="round"/><path d="M13 5 7.6 13H12l-.8 5.2 4.9-6.8h-4.3z" fill="#fff" opacity=".45"/></svg>`,
chest: `<svg viewBox="0 0 24 24"><defs><linearGradient id="bpChestWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d97706"/><stop offset=".5" stop-color="#b45309"/><stop offset="1" stop-color="#78350f"/></linearGradient><linearGradient id="bpChestLid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbbf24"/><stop offset=".55" stop-color="#d97706"/><stop offset="1" stop-color="#92400e"/></linearGradient><linearGradient id="bpChestMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fef3c7"/><stop offset=".5" stop-color="#eab308"/><stop offset="1" stop-color="#a16207"/></linearGradient></defs><ellipse cx="12" cy="21.6" rx="9.5" ry="1.6" fill="#000" opacity=".45"/><path d="M12 3.2c-4.6 0-7.5 2.6-7.5 6.4v.9h15v-.9c0-3.8-2.9-6.4-7.5-6.4z" fill="url(#bpChestLid)" stroke="#451a03" stroke-width="1.1" stroke-linejoin="round"/><path d="M5.2 8.6c1.8-2.6 4-3.9 6.8-3.9s5 .13 6.8 3.9" fill="none" stroke="#fde68a" stroke-width="1" opacity=".8" stroke-linecap="round"/><rect x="4" y="9.8" width="16" height="10.6" rx="1.6" fill="url(#bpChestWood)" stroke="#451a03" stroke-width="1.1"/><rect x="4" y="9.8" width="16" height="2" rx="1" fill="#92400e" opacity=".9"/><path d="M7.2 9.8v10.6M16.8 9.8v10.6" stroke="url(#bpChestMetal)" stroke-width="1.9"/><rect x="10.4" y="12.4" width="3.2" height="5.4" rx="1.1" fill="url(#bpChestMetal)" stroke="#713f12" stroke-width=".8"/><circle cx="12" cy="14.6" r="1.5" fill="#451a03"/><path d="M12 15.4v1.9" stroke="#451a03" stroke-width="1" stroke-linecap="round"/><circle cx="5.6" cy="11.4" r=".85" fill="#fef3c7" stroke="#a16207" stroke-width=".5"/><circle cx="18.4" cy="11.4" r=".85" fill="#fef3c7" stroke="#a16207" stroke-width=".5"/><path d="M8.6 5.4l.9 1.6M15.4 4.8l.8 1.7" stroke="#fef9c3" stroke-width=".9" stroke-linecap="round" opacity=".95"/></svg>`,
continue: `<svg viewBox="0 0 24 24"><path d="M12 20.5C5.5 15 3.5 11.2 3.5 8.2 3.5 5.4 5.7 3.5 8.4 3.5c1.5 0 2.9.7 3.6 1.8.7-1.1 2.1-1.8 3.6-1.8 2.7 0 4.9 1.9 4.9 4.7 0 3-2 6.8-8.5 12.3z" fill="#f472b6" stroke="#9d174d" stroke-width="1.3" stroke-linejoin="round"/><path d="M7.6 8.6c1-1.6 2.6-2.5 4.4-2.5" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".7"/></svg>`,
boost: `<svg viewBox="0 0 24 24"><path d="M12 2l2.4 6.9H21l-5.4 4.2 2 7-5.6-4.1L6.4 20l2-7L3 8.9h6.6z" fill="#c084fc" stroke="#6b21a8" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 6.2l1.2 3.4h3.6l-2.9 2.2.9 3.5-2.8-2.1-2.8 2.1.9-3.5-2.9-2.2h3.6z" fill="#fff" opacity=".38"/></svg>`,
totem: `<svg viewBox="0 0 24 24"><path d="M12 1l4 7-4 15L8 8z" fill="#22d3ee" stroke="#155e75" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 8h8" stroke="#fff" stroke-width="1.2" opacity=".8"/></svg>`,
accessory: `<svg viewBox="0 0 64 64"><use href="#icon-wand"/></svg>`,
style: `<svg viewBox="0 0 64 64"><use href="#icon-crown"/></svg>`
};
function chestPrizeIcon(prize) {
const n = String(prize.name || "").toUpperCase();
const d = String(prize.desc || "").toUpperCase();
if (n.includes("ACCESSORIO") || n.includes("ACCESSORY")) return "accessory";
if (n.includes("TOTEM")) return "totem";
if (n.includes("CASSA") || n.includes("CHEST")) return "chest";
if (n.includes("CONTINUA") || n.includes("CONTINUE") || n.includes("ARSENALE")) return "continue";
if (n.includes("BOOST") || n.includes("RADDOPPIA") || n.includes("2X XP")) return "boost";
if (n.includes("XP")) return "xp";
if (d.includes("PROFILO") || d.includes("PROFILE")) return "style";
return "star";
}
function renderBattlePass() {
const track = document.getElementById("battlePassTrack");
if (!track) return;
const currentXP = window.ttCoreBridge ? window.ttCoreBridge.getCurrentXP() : 0;
const currentLevel = getBattlePassLevelFromXP(currentXP);
track.innerHTML = "";
const NODE_W = (window.innerWidth < 700 ? 88 : 140);
const LINE_Y = 62;
track.style.width = (BP_MAX_LEVEL * NODE_W) + "px";
track.style.height = "196px";
const line = document.createElement("div");
line.className = "bp-center-line";
line.style.top = LINE_Y + "px";
line.style.setProperty("width", (BP_MAX_LEVEL * NODE_W) + "px", "important");
track.appendChild(line);
const fill = document.createElement("div");
fill.className = "bp-line-fill";
fill.style.top = LINE_Y + "px";
fill.style.width = Math.max(0, (currentLevel - 0.5) * NODE_W) + "px";
track.appendChild(fill);
for (let lv = 1; lv <= BP_MAX_LEVEL; lv++) {
const tick = document.createElement("div");
tick.className = "bp-tick" + ((lv % 20 === 0 || lv % 25 === 0 || lv % 50 === 0) ? " bp-tick-big" : "");
tick.style.left = ((lv - 0.5) * NODE_W) + "px";
track.appendChild(tick);
}
const bpState = loadState();
const bpMs = bpState.claimedLevelMilestones || {};
const isClaimed = (lv) => !!bpMs["bp_" + lv];
for (let lv = 1; lv <= BP_MAX_LEVEL; lv++) {
const rewards = getBattlePassRewardsForLevel(lv);
const isMilestone = lv % 20 === 0 || lv % 25 === 0 || lv % 50 === 0;
const stateCls = isClaimed(lv) ? "bp-done" : (lv <= currentLevel ? "bp-claimable" : "bp-future");
const node = document.createElement("div");
node.className = "bp-node " + stateCls + (lv % 2 ? " bp-alt" : "") + (isMilestone ? " bp-milestone" : "");
node.dataset.lv = lv;
node.style.left = ((lv - 1) * NODE_W) + "px";
const medal = document.createElement("div");
medal.className = "bp-medal";
medal.innerHTML = `<span class="bp-medal-lv">${lv}</span>`;
const chips = document.createElement("div");
chips.className = "bp-chips";
rewards.forEach(rw => {
const chip = document.createElement("div");
chip.className = "bp-chip bp-chip-" + rw.kind;
chip.title = rw.label;
chip.style.animationDelay = Math.min(150 + lv * 14, 700) + "ms";
chip.innerHTML = BP_ICONS[rw.kind] || BP_ICONS.xp;
chips.appendChild(chip);
});
node.appendChild(medal);
node.appendChild(chips);
if (stateCls === "bp-claimable") {
node.addEventListener("click", (ev) => {
ev.stopPropagation();
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
claimBattlePassReward(lv);
});
}
track.appendChild(node);
}
const youTag = document.createElement("div");
youTag.className = "bp-you-tag";
youTag.textContent = "YOU";
youTag.style.left = ((currentLevel - 0.5) * NODE_W) + "px";
track.appendChild(youTag);
const xpOrb = document.createElement("div");
xpOrb.className = "bp-xp-orb";
const xpShort = currentXP >= 1000000 ? (currentXP / 1000000).toFixed(currentXP >= 10000000 ? 0 : 1) + "M"
: currentXP >= 1000 ? Math.round(currentXP / 1000) + "K" : String(currentXP);
xpOrb.innerHTML = `<span class="bp-orb-lv">LV ${currentLevel}</span><span class="bp-orb-xp">${xpShort} XP</span>`;
xpOrb.style.left = ((currentLevel - 0.5) * NODE_W) + "px";
xpOrb.title = currentXP.toLocaleString("en-US") + " XP";
track.appendChild(xpOrb);
const curNode = track.querySelector(".bp-node.bp-claimable") || track.querySelector(".bp-node.bp-current");
if (curNode) {
requestAnimationFrame(() => {
track.scrollLeft = Math.max(0, curNode.offsetLeft - track.clientWidth * 0.4);
});
}
if (!track.dataset.claimBound) {
track.dataset.claimBound = "1";
track.addEventListener("click", (e) => {
const node = e.target.closest(".bp-node.bp-claimable");
if (!node) return;
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
claimBattlePassReward(Number(node.dataset.lv));
});
}
const progFill = document.getElementById("bpProgressFill");
const progText = document.getElementById("bpProgressText");
if (progFill && progText) {
const reqNow = bpLevelXpRequirement(currentLevel);
const reqNext = bpLevelXpRequirement(Math.min(BP_MAX_LEVEL, currentLevel + 1));
const span = Math.max(1, reqNext - reqNow);
const pct = currentLevel >= BP_MAX_LEVEL ? 100 : Math.max(0, Math.min(100, ((currentXP - reqNow) / span) * 100));
progFill.style.width = pct.toFixed(1) + "%";
progText.textContent = currentLevel >= BP_MAX_LEVEL
? "MAX LEVEL"
: Math.max(0, reqNext - currentXP).toLocaleString("en-US") + " XP TO LV " + (currentLevel + 1);
}
}
const INVENTORY_ART_SVGS = {
    "mini-chest-icon": `<svg class="inventory-art-svg" viewBox="0 0 100 86" aria-hidden="true">
        <defs>
            <linearGradient id="inv-crate" x1="0" y1="0" x2=".2" y2="1"><stop stop-color="#f4bd72"/><stop offset=".42" stop-color="#a95c32"/><stop offset="1" stop-color="#43272a"/></linearGradient>
            <linearGradient id="inv-crate-metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff5c3"/><stop offset=".4" stop-color="#e4b54a"/><stop offset="1" stop-color="#805020"/></linearGradient>
            <radialGradient id="inv-crate-gem" cx=".28" cy=".2"><stop stop-color="#fff"/><stop offset=".35" stop-color="#a8f6ff"/><stop offset="1" stop-color="#2184da"/></radialGradient>
            <filter id="inv-crate-shadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/><feOffset dy="4" result="o"/><feComponentTransfer in="o"><feFuncA type="linear" slope=".55"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <ellipse cx="50" cy="78" rx="35" ry="5" fill="#020617" opacity=".55"/>
        <g filter="url(#inv-crate-shadow)">
            <path d="M12 35 20 24h60l8 11v35H12z" fill="url(#inv-crate)" stroke="#391f20" stroke-width="4" stroke-linejoin="round"/>
            <path d="M17 37h66v7H17zm0 24h66v7H17z" fill="url(#inv-crate-metal)" stroke="#6b4225" stroke-width="1.5"/>
            <path d="M26 34v34m48-34v34" stroke="url(#inv-crate-metal)" stroke-width="8"/>
            <path d="M13 37h74v7H13z" fill="url(#inv-crate-metal)"/>
            <path d="M18 34 24 20q2-5 8-5h36q6 0 8 5l8 15-7 6H24z" fill="url(#inv-crate)" stroke="#472527" stroke-width="3" stroke-linejoin="round"/>
            <path d="M22 35 30 19h40l8 16" fill="none" stroke="url(#inv-crate-metal)" stroke-width="5" stroke-linecap="round"/>
            <path d="M44 38h12v17H44z" rx="3" fill="url(#inv-crate-metal)" stroke="#fff2b6" stroke-width="2"/>
            <path d="m50 40 6 5-2 7h-8l-2-7z" fill="url(#inv-crate-gem)" stroke="#fff" stroke-width="1.4"/>
            <circle cx="19" cy="40" r="1.8" fill="#fff"/><circle cx="81" cy="40" r="1.8" fill="#fff"/>
        </g>
    </svg>`,
    "art-ultra-chest": `<svg class="inventory-art-svg" viewBox="0 0 100 90" aria-hidden="true">
        <defs>
            <linearGradient id="ultra-body" x1="0" y1="0" x2=".25" y2="1"><stop stop-color="#3b2a63"/><stop offset=".45" stop-color="#171233"/><stop offset="1" stop-color="#05030f"/></linearGradient>
            <linearGradient id="ultra-lid" x1="0" y1="0" x2=".25" y2="1"><stop stop-color="#4c3a7d"/><stop offset=".5" stop-color="#241b4a"/><stop offset="1" stop-color="#0b0718"/></linearGradient>
            <linearGradient id="ultra-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff7c2"/><stop offset=".45" stop-color="#f5b73c"/><stop offset="1" stop-color="#9a5f12"/></linearGradient>
            <radialGradient id="ultra-gem" cx=".3" cy=".25" r=".9"><stop stop-color="#fff"/><stop offset=".3" stop-color="#a5f3fc"/><stop offset=".62" stop-color="#22d3ee"/><stop offset="1" stop-color="#7c3aed"/></radialGradient>
            <radialGradient id="ultra-halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,240,180,.95)"/><stop offset=".45" stop-color="rgba(251,191,36,.55)"/><stop offset="1" stop-color="rgba(251,191,36,0)"/></radialGradient>
        </defs>
        <ellipse cx="50" cy="82" rx="36" ry="5" fill="#020617" opacity=".6"/>
        <circle cx="50" cy="44" r="34" fill="url(#ultra-halo)"/>
        <g stroke="url(#ultra-gold)" stroke-width="2.4" stroke-linecap="round" opacity=".9">
            <path d="M50 6v8M50 74v8M14 44h8M78 44h8M23 17l6 6M71 17l-6 6M23 71l6-6M71 71l-6-6"/>
        </g>
        <path d="M50 12l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff7c2"/>
        <path d="M18 34 26 26h48l8 8v38H18z" fill="url(#ultra-body)" stroke="#f5b73c" stroke-width="3" stroke-linejoin="round"/>
        <path d="M18 34 26 26h48l8 8" fill="none" stroke="#ffe9a8" stroke-width="2" opacity=".8"/>
        <path d="M18 42h64v6H18z" fill="url(#ultra-gold)" opacity=".9"/>
        <path d="M22 48v26m56-26v26" stroke="url(#ultra-gold)" stroke-width="7"/>
        <path d="M22 48v26m56-26v26" stroke="#fff3c4" stroke-width="2" opacity=".6"/>
        <path d="M20 72h60l-4 8H24z" fill="url(#ultra-lid)" stroke="#f5b73c" stroke-width="2"/>
        <rect x="44" y="34" width="12" height="18" rx="3" fill="url(#ultra-gold)" stroke="#fff2b0" stroke-width="1.6"/>
        <path d="m50 36 5.5 6-2 9h-7l-2-9z" fill="url(#ultra-gem)" stroke="#e0f7ff" stroke-width="1.2"/>
        <path d="M47 38l3-2 3 2-1.5 8h-3z" fill="#fff" opacity=".7"/>
        <circle cx="22" cy="37" r="2" fill="#fff"/><circle cx="78" cy="37" r="2" fill="#fff"/>
        <circle cx="26" cy="79" r="2.2" fill="#a5f3fc"/><circle cx="74" cy="79" r="2.2" fill="#a5f3fc"/>
    </svg>`,
    "art-revive-heart": `<svg class="inventory-art-svg" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
            <linearGradient id="inv-heart" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#fff3ff"/><stop offset=".23" stop-color="#ff9ed7"/><stop offset=".57" stop-color="#ed3e82"/><stop offset="1" stop-color="#84234e"/></linearGradient>
            <linearGradient id="inv-heart-shine" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
            <filter id="inv-heart-glow" x="-45%" y="-45%" width="190%" height="190%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <path d="M50 85 17 55C-2 35 14 12 33 16c8 2 13 8 17 14 4-6 9-12 17-14 19-4 35 19 16 39z" fill="#551e49" opacity=".65" transform="translate(2 5)"/>
        <path d="M50 82 18 53C0 35 14 14 32 17c8 1 14 7 18 14 4-7 10-13 18-14 18-3 32 18 14 36z" fill="url(#inv-heart)" stroke="#ffe0f4" stroke-width="3" filter="url(#inv-heart-glow)"/>
        <path d="M24 33c3-8 12-11 20-6" fill="none" stroke="url(#inv-heart-shine)" stroke-width="7" stroke-linecap="round"/>
        <path d="m54 36 7 12-6 2 4 12-14-17 7-1z" fill="#fff8d4" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="m17 18 2 5 5 2-5 2-2 5-2-5-5-2 5-2zM81 55l1.5 3.5L86 60l-3.5 1.5L81 65l-1.5-3.5L76 60l3.5-1.5z" fill="#fff" filter="url(#inv-heart-glow)"/>
    </svg>`,
    "art-xp-bolt": `<svg class="inventory-art-svg" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
            <linearGradient id="inv-bolt" x1=".2" y1="0" x2=".7" y2="1"><stop stop-color="#fffbd0"/><stop offset=".28" stop-color="#ffe76c"/><stop offset=".65" stop-color="#f79b27"/><stop offset="1" stop-color="#bf4728"/></linearGradient>
            <filter id="inv-bolt-glow" x="-55%" y="-45%" width="210%" height="190%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <path d="M61 7 21 55h24l-7 38 43-55H54z" fill="#753a83" opacity=".75" transform="translate(3 4)"/>
        <path d="M59 7 19 55h24l-7 38 43-55H52z" fill="url(#inv-bolt)" stroke="#fff3a7" stroke-width="4" stroke-linejoin="round" filter="url(#inv-bolt-glow)"/>
        <path d="m56 21-23 29h18l-5 23 25-32H54z" fill="#fffde8" opacity=".92"/>
        <path d="m20 22-4-7m66 5 6-5M16 74l-7 4" stroke="#fff" stroke-width="3" stroke-linecap="round" filter="url(#inv-bolt-glow)"/>
    </svg>`,
    "art-xp-star": `<svg class="inventory-art-svg" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
            <linearGradient id="inv-star-coin" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="#fffbd0"/><stop offset=".22" stop-color="#ffe77a"/><stop offset=".55" stop-color="#ffbb27"/><stop offset="1" stop-color="#a65c18"/></linearGradient>
            <radialGradient id="inv-star-face" cx=".3" cy=".2"><stop stop-color="#fff7bd"/><stop offset=".5" stop-color="#ffd047"/><stop offset="1" stop-color="#e58c18"/></radialGradient>
            <filter id="inv-star-glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <circle cx="51" cy="54" r="39" fill="#653b25" opacity=".56"/>
        <circle cx="48" cy="48" r="39" fill="url(#inv-star-coin)" stroke="#fff4b1" stroke-width="4" filter="url(#inv-star-glow)"/>
        <circle cx="48" cy="48" r="31" fill="url(#inv-star-face)" stroke="#b8741b" stroke-width="2.5"/>
        <circle cx="48" cy="48" r="27" fill="none" stroke="#fff5c7" stroke-width="1.5" stroke-dasharray="3 3"/>
        <path d="m48 24 7.3 14.8 16.3 2.4-11.8 11.5 2.8 16.2L48 61.2l-14.6 7.7 2.8-16.2-11.8-11.5 16.3-2.4z" fill="#fff3a3" stroke="#c37920" stroke-width="2" stroke-linejoin="round"/>
        <path d="m48 30 4.7 9.5 10.5 1.5-7.6 7.4 1.8 10.4-9.4-5-9.4 5 1.8-10.4-7.6-7.4 10.5-1.5z" fill="#fffbdc"/>
        <path d="M25 29q9-12 19-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
        <path d="m81 20 2.2 5.2 5.3 2-5.3 1.9-2.2 5.3-1.9-5.3-5.3-1.9 5.3-2z" fill="#fff" filter="url(#inv-star-glow)"/>
    </svg>`,
    "art-ostrich-totem": `<svg class="inventory-art-svg" viewBox="0 0 100 110" aria-hidden="true">
        <defs>
            <linearGradient id="inv-totem-gold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff3b0"/><stop offset=".4" stop-color="#f5c542"/><stop offset=".75" stop-color="#b97a1e"/><stop offset="1" stop-color="#6e3f10"/></linearGradient>
            <linearGradient id="inv-totem-dark" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8a5a24"/><stop offset="1" stop-color="#3d2208"/></linearGradient>
            <radialGradient id="inv-totem-glow" cx=".5" cy=".25" r=".8"><stop stop-color="#ffe9a0" stop-opacity=".95"/><stop offset=".55" stop-color="#f5b93e" stop-opacity=".35"/><stop offset="1" stop-color="#f5b93e" stop-opacity="0"/></radialGradient>
            <filter id="inv-totem-glowf" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <ellipse cx="50" cy="103" rx="34" ry="5" fill="#020617" opacity=".5"/>
        <rect x="18" y="62" width="64" height="40" rx="10" fill="url(#inv-totem-dark)" stroke="#2a1604" stroke-width="3"/>
        <rect x="14" y="52" width="72" height="18" rx="8" fill="url(#inv-totem-gold)" stroke="#5e350c" stroke-width="3"/>
        <rect x="22" y="40" width="56" height="18" rx="8" fill="url(#inv-totem-gold)" stroke="#5e350c" stroke-width="3"/>
        <path d="M50 6c14 0 22 10 22 22 0 8-4 14-9 18l-4 8H41l-4-8c-5-4-9-10-9-18 0-12 8-22 22-22z" fill="url(#inv-totem-gold)" stroke="#5e350c" stroke-width="3" filter="url(#inv-totem-glowf)"/>
        <circle cx="42" cy="22" r="4.5" fill="#2a1604"/><circle cx="58" cy="22" r="4.5" fill="#2a1604"/>
        <circle cx="43.5" cy="20.5" r="1.5" fill="#fff"/><circle cx="59.5" cy="20.5" r="1.5" fill="#fff"/>
        <path d="M36 30c5 5 23 5 28 0-4 8-10 12-14 12s-10-4-14-12z" fill="#e8912d"/>
        <path d="M50 8v88M30 20l8 10m32-10-8 10M28 60l10 6m34-6-10 6" stroke="#ffe9a0" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>
        <path d="m22 14 3 7 7 3-7 3-3 7-3-7-7-3 7-3zM80 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff3b0" filter="url(#inv-totem-glowf)"/>
        <rect x="50" y="96" width="0" height="0" fill="url(#inv-totem-glow)"/>
    </svg>`
};
function renderInventoryModal() {
const state = loadState();
const grid = document.getElementById("inventoryGridContainer");
if (!grid) return;
grid.innerHTML = "";
const items = [
{
artClass: "mini-chest-icon",
name: t("CASSA SFARZOSA", "LUXURY CHEST"),
qty: state.luxuryChests,
desc: t("Aprila per trovare fino a 5.000 XP rari, vite Continua, potenziamenti XP e stili per il tuo nome!", "Open to find up to 5,000 rare XP, Continue tokens, XP boosters and Name Styles!"),
isChest: true,
showBtn: true,
btnLabel: state.luxuryChests > 0 ? t("APRI CASSA!", "OPEN CHEST!") : t("NESSUNA CASSA", "NO CHESTS"),
disabled: state.luxuryChests <= 0,
onAction: () => openLuxuryChestModal(),
showAdBtn: state.luxuryChests < MAX_ITEM_STACK
},
{
artClass: "art-revive-heart",
name: t("CONTINUA (+3.0s)", "CONTINUE (+3.0s)"),
qty: state.reviveTokens,
desc: t("Quando perdi una partita, ti permette di continuare dallo stesso punteggio con +3.0 secondi extra!", "When you lose a match, lets you continue from your score with +3.0 extra seconds!"),
isChest: false,
showBtn: false
},
{
artClass: "art-xp-bolt",
name: t("BOOST +15% XP", "+15% XP BOOST"),
qty: state.xp15Tokens,
desc: t("A fine partita aumenta del +15% tutti i punti esperienza (XP) che hai appena guadagnato!", "At the end of a match, boosts all Experience Points (XP) you just earned by +15%!"),
isChest: false,
showBtn: false
},
{
artClass: "art-xp-star",
name: t("RADDOPPIA 2X XP", "2X XP DOUBLER"),
qty: state.xp2xTokens,
desc: t("Oggetto rarissimo delle casse: raddoppia (2X) tutti gli XP guadagnati alla fine della partita!", "Ultra-rare chest drop: doubles (2X) all XP earned at the end of the match!"),
isChest: false,
showBtn: false
},
{
artClass: "art-ultra-chest",
name: t("CASSA ULTRA RARA", "ULTRA RARE CHEST"),
qty: state.ultraChests || 0,
desc: t("Cassa LEGENDARIA sbloccata al Livello 50 e da missioni epiche! Contiene XP potenziati, Accessori di inizio partita esclusivi e fino all'8% di TOTEM STRUZZO!", "LEGENDARY chest unlocked at Level 50 and from epic missions! Contains boosted XP, exclusive start accessories and up to 8% OSTRICH TOTEM chance!"),
isChest: true,
ultra: true,
showBtn: true,
btnLabel: (state.ultraChests || 0) > 0 ? t("APRI CASSA ULTRA!", "OPEN ULTRA CHEST!") : t("NESSUNA CASSA", "NO CHESTS"),
disabled: (state.ultraChests || 0) <= 0,
onAction: () => openUltraChestModal(),
showAdBtn: false
},
{
artClass: "art-ostrich-totem",
name: t("TOTEM STRUZZO", "OSTRICH TOTEM"),
qty: state.ostrichTotems || 0,
maxStack: OSTRICH_TOTEM_MAX_STACK,
desc: t("Oggetto SUPER MEGA RARO reperibile solo nelle Casse! Se lo attivi prima di giocare e muori, lo Struzzo Totem irrompe con luce dorata e ti riporta in partita con timer pieno e stesso punteggio! (Max 1 a partita)", "SUPER MEGA RARE chest-only drop! Activate before playing: if you die, the Ostrich Totem bursts in with golden light and revives you with a full timer and your score! (Max 1 per run)"),
isChest: false,
showBtn: false
}
];
items.forEach(it => {
const card = document.createElement("div");
card.className = "item-card" + (it.isChest ? " luxury-item-card" : "") + (it.ultra ? " ultra-chest-item-card" : "");
const visualCol = document.createElement("div");
visualCol.className = "item-visual-col";
const artBox = document.createElement("div");
artBox.className = "drawn-item-art";
const artInner = document.createElement("div");
artInner.className = it.artClass;
artInner.innerHTML = INVENTORY_ART_SVGS[it.artClass] || "";
artBox.appendChild(artInner);
const qtyPill = document.createElement("div");
const itemMaxStack = it.maxStack || MAX_ITEM_STACK;
qtyPill.className = "item-qty-pill" + (it.qty >= itemMaxStack ? " max-cap-reached" : "");
qtyPill.textContent = it.qty + " " + t("di", "of") + " " + itemMaxStack;
visualCol.appendChild(artBox);
visualCol.appendChild(qtyPill);
const infoCol = document.createElement("div");
infoCol.className = "item-info-col";
const nameEl = document.createElement("div");
nameEl.className = "item-name";
nameEl.textContent = it.name;
const yellowBox = document.createElement("div");
yellowBox.className = "item-yellow-desc-box";
yellowBox.textContent = it.desc;
infoCol.appendChild(nameEl);
infoCol.appendChild(yellowBox);
if (it.showBtn) {
const btn = document.createElement("button");
btn.className = "item-action-btn";
btn.textContent = it.btnLabel;
btn.disabled = it.disabled;
if (!it.disabled && it.onAction) btn.addEventListener("click", it.onAction);
infoCol.appendChild(btn);
}
if (it.showAdBtn) {
const adBtn = document.createElement("button");
adBtn.className = "item-action-btn";
adBtn.style.background = "linear-gradient(180deg, #4ade80 0%, #15803d 100%)";
adBtn.textContent = t("🎬 VIDEO: +1 CASSA GRATIS", "🎬 WATCH AD: +1 FREE CHEST");
adBtn.addEventListener("click", () => {
if (window.ttCoreBridge && window.ttCoreBridge.showRewardedAd) {
window.ttCoreBridge.showRewardedAd(() => {
const fresh = loadState();
fresh.luxuryChests = clampItemStack(fresh.luxuryChests + 1);
saveState(fresh);
updateAllAlertDots();
if (window.ttCoreBridge) window.ttCoreBridge.playXpSound();
showXpGainToast(t("+1 CASSA SFARZOSA OTTENUTA!", "+1 LUXURY CHEST GRANTED!"));
renderInventoryModal();
});
}
});
infoCol.appendChild(adBtn);
}
card.appendChild(visualCol);
card.appendChild(infoCol);
grid.appendChild(card);
});
}
const ACCESSORY_ART_SVGS = {
f1: `<svg viewBox="0 0 220 110" aria-hidden="true"><rect x="12" y="18" width="196" height="66" rx="16" fill="url(#accF1Housing)" stroke="#0a0a0f" stroke-width="4"/><rect x="12" y="12" width="196" height="12" rx="6" fill="#3f3f46" stroke="#0a0a0f" stroke-width="2"/><circle class="art-f1-l1" cx="46" cy="52" r="15" fill="#3f3f46" stroke="#0a0a0f" stroke-width="3"/><circle class="art-f1-l2" cx="80" cy="52" r="15" fill="#3f3f46" stroke="#0a0a0f" stroke-width="3"/><circle class="art-f1-l3" cx="114" cy="52" r="15" fill="#3f3f46" stroke="#0a0a0f" stroke-width="3"/><circle class="art-f1-l4" cx="148" cy="52" r="15" fill="#3f3f46" stroke="#0a0a0f" stroke-width="3"/><circle class="art-f1-l5" cx="182" cy="52" r="15" fill="#3f3f46" stroke="#0a0a0f" stroke-width="3"/><defs><linearGradient id="accF1Housing" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a35"/><stop offset="1" stop-color="#0a0a10"/></linearGradient></defs></svg>`,
pistol: `<svg viewBox="0 0 280 150" aria-hidden="true"><defs><linearGradient id="accChrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fafc"/><stop offset=".35" stop-color="#cbd5e1"/><stop offset=".55" stop-color="#64748b"/><stop offset=".75" stop-color="#e2e8f0"/><stop offset="1" stop-color="#334155"/></linearGradient><linearGradient id="accGrip" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1e293b"/><stop offset=".5" stop-color="#3b4a63"/><stop offset="1" stop-color="#0f172a"/></linearGradient><linearGradient id="accSteelDark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#475569"/><stop offset="1" stop-color="#1e293b"/></linearGradient></defs><path d="M40 42c-10-6-16-14-14-24 4-4 10-2 13 4l7 11c2 4 1 9-3 12z" fill="#64748b" stroke="#0f172a" stroke-width="2.5"/><circle cx="38" cy="22" r="4" fill="#334155" stroke="#0f172a" stroke-width="2"/><path d="M54 36c-6-8 2-16 10-14l4 2" fill="none" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/><rect x="24" y="36" width="196" height="36" rx="11" fill="url(#accChrome)" stroke="#0f172a" stroke-width="3"/><g stroke="#475569" stroke-width="2" opacity=".8"><path d="M48 41v28M57 41v28M66 41v28M212 41v28M221 41v28M230 41v28"/></g><rect x="30" y="40" width="184" height="5" rx="2.5" fill="#fff" opacity=".55"/><rect x="132" y="42" width="34" height="13" rx="3" fill="#0f172a" opacity=".9"/><rect x="136" y="45" width="26" height="3" rx="1.5" fill="#334155"/><path d="M46 36V24h18v12" fill="none" stroke="#334155" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="212" y="26" width="9" height="14" rx="2" fill="#334155" stroke="#0f172a" stroke-width="2"/><rect x="218" y="44" width="30" height="20" rx="5" fill="#334155" stroke="#0f172a" stroke-width="2.5"/><rect x="244" y="47" width="10" height="14" rx="3" fill="#1e293b" stroke="#0f172a" stroke-width="2"/><rect x="248" y="49" width="4" height="10" rx="2" fill="#020617"/><path d="M28 72h216c0 7-5 11-12 11H54c-10 0-16-5-18-14l-4-10z" fill="url(#accSteelDark)" stroke="#0f172a" stroke-width="3"/><rect x="150" y="72" width="26" height="7" rx="3.5" fill="#334155" stroke="#0f172a" stroke-width="2"/><path d="M108 82v14c0 11 9 19 20 19h10c11 0 20-8 20-19v-14" fill="none" stroke="#0f172a" stroke-width="6"/><path d="M108 82v14c0 11 9 19 20 19h10c11 0 20-8 20-19v-14" fill="none" stroke="#94a3b8" stroke-width="2.5"/><path d="M130 84v20c0 4 3 9 9 9s9-5 9-9v-19" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/><path d="M66 92l-18 48c-2 8 2 15 11 15h30c9 0 13-7 11-15l-19-48z" fill="url(#accGrip)" stroke="#0f172a" stroke-width="3"/><g stroke="#0f172a" stroke-width="1.4" opacity=".55"><path d="M60 100l14 40M70 100l12 42M80 100l10 44M90 100l8 44M100 100l6 42"/><path d="M66 108l20 34M78 108l18 36M92 108l14 36"/></g><rect x="58" y="148" width="56" height="10" rx="5" fill="#1e293b" stroke="#0f172a" stroke-width="2"/><circle cx="162" cy="62" r="5" fill="#facc15" stroke="#a16207" stroke-width="1.5"/></svg>`,
hourglass: `<svg viewBox="0 0 160 200" aria-hidden="true"><defs><linearGradient id="accGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#d4af37"/><stop offset="1" stop-color="#8a6a1f"/></linearGradient><linearGradient id="accGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(224,242,254,.4)"/><stop offset=".5" stop-color="rgba(186,230,253,.1)"/><stop offset="1" stop-color="rgba(186,230,253,.32)"/></linearGradient><radialGradient id="accSandGlow" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#fef3c7"/><stop offset=".6" stop-color="#fbbf24"/><stop offset="1" stop-color="#d97706"/></radialGradient></defs><rect x="34" y="8" width="92" height="18" rx="9" fill="url(#accGold)" stroke="#5e350c" stroke-width="2.5"/><rect x="34" y="174" width="92" height="18" rx="9" fill="url(#accGold)" stroke="#5e350c" stroke-width="2.5"/><circle cx="34" cy="17" r="8" fill="url(#accGold)" stroke="#5e350c" stroke-width="2"/><circle cx="126" cy="17" r="8" fill="url(#accGold)" stroke="#5e350c" stroke-width="2"/><circle cx="34" cy="183" r="8" fill="url(#accGold)" stroke="#5e350c" stroke-width="2"/><circle cx="126" cy="183" r="8" fill="url(#accGold)" stroke="#5e350c" stroke-width="2"/><rect x="44" y="26" width="10" height="148" rx="5" fill="url(#accGold)" stroke="#5e350c" stroke-width="2"/><rect x="106" y="26" width="10" height="148" rx="5" fill="url(#accGold)" stroke="#5e350c" stroke-width="2"/><rect x="41" y="58" width="16" height="6" rx="3" fill="#8a6a1f"/><rect x="103" y="58" width="16" height="6" rx="3" fill="#8a6a1f"/><rect x="41" y="136" width="16" height="6" rx="3" fill="#8a6a1f"/><rect x="103" y="136" width="16" height="6" rx="3" fill="#8a6a1f"/><path d="M54 28c0 30 12 48 26 60-14 12-26 30-26 60h52c0-30-12-48-26-60 14-12 26-30 26-60z" fill="url(#accGlass)" stroke="#d4af37" stroke-width="3"/><path d="M66 40c10 0 18 5 24 13H42c6-8 14-13 24-13z" fill="url(#accSandGlow)"/><g fill="#fef3c7"><circle cx="70" cy="46" r="1.7"/><circle cx="82" cy="43" r="1.7"/><circle cx="93" cy="48" r="1.5"/><circle cx="77" cy="52" r="1.4"/><circle cx="88" cy="55" r="1.3"/></g><rect x="76" y="68" width="8" height="60" rx="4" fill="#fde68a" opacity=".85"/><path class="art-sand" d="M62 140c7-5 13-5 18 0 4 3 9 3 14 0v26H48v-26c5 3 10 3 14 0z" fill="url(#accSandGlow)" opacity=".95"/><rect x="70" y="92" width="20" height="14" rx="4" fill="#78350f" stroke="#451a03" stroke-width="2"/><path d="M60 42c2 22 8 36 15 48" stroke="#fff" stroke-width="5" opacity=".28" fill="none" stroke-linecap="round"/><path d="M110 46c-2 20-8 34-14 46" stroke="#fff" stroke-width="4" opacity=".2" fill="none" stroke-linecap="round"/><path d="M55 32c0 24 10 42 23 55" stroke="#fff" stroke-width="2.4" opacity=".4" fill="none" stroke-linecap="round"/><path d="M105 32c0 24-10 42-23 55" stroke="#7c5a1e" stroke-width="2.2" opacity=".3" fill="none" stroke-linecap="round"/><rect x="37" y="11" width="86" height="4" rx="2" fill="#fff" opacity=".4"/><rect x="37" y="185" width="86" height="4" rx="2" fill="#fff" opacity=".25"/><rect x="24" y="192" width="112" height="7" rx="3.5" fill="url(#accGold)" stroke="#5e350c" stroke-width="1.5"/><g fill="#fde68a"><circle cx="58" cy="160" r="1.7"/><circle cx="70" cy="164" r="1.5"/><circle cx="90" cy="164" r="1.6"/><circle cx="99" cy="159" r="1.4"/><circle cx="64" cy="168" r="1.4"/><circle cx="80" cy="170" r="1.6"/><circle cx="92" cy="168" r="1.3"/><circle cx="73" cy="172" r="1.2"/></g><path d="M61 66l1.1 2.8 2.8 1.1-2.8 1.1-1.1 2.8-1.1-2.8-2.8-1.1 2.8-1.1z" fill="#fff" opacity=".85"/><circle cx="80" cy="98" r="2.6" fill="#fff" opacity=".9"/><circle cx="80" cy="98" r="5" fill="#fde68a" opacity=".4"/></svg>`,
basketball: `<svg viewBox="0 0 300 200" aria-hidden="true"><defs><linearGradient id="accBoardGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="rgba(186,230,253,.4)"/><stop offset="1" stop-color="rgba(125,211,252,.06)"/></linearGradient><linearGradient id="accPole" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#64748b"/><stop offset=".5" stop-color="#94a3b8"/><stop offset="1" stop-color="#334155"/></linearGradient><radialGradient id="accBall" cx=".35" cy=".3" r=".95"><stop offset="0" stop-color="#fdba74"/><stop offset=".5" stop-color="#f97316"/><stop offset="1" stop-color="#9a3412"/></radialGradient></defs><rect x="270" y="172" width="26" height="16" rx="5" fill="#1e293b"/><rect x="264" y="166" width="38" height="11" rx="5" fill="#334155" stroke="#0f172a" stroke-width="2.5"/><rect x="270" y="14" width="18" height="156" rx="8" fill="url(#accPole)" stroke="#0f172a" stroke-width="3"/><rect x="274" y="18" width="4" height="146" rx="2" fill="#fff" opacity=".3"/><rect x="196" y="34" width="80" height="14" rx="7" fill="url(#accPole)" stroke="#0f172a" stroke-width="2.5"/><rect x="200" y="37" width="70" height="3" rx="1.5" fill="#fff" opacity=".35"/><rect x="186" y="10" width="80" height="98" rx="9" fill="url(#accBoardGlass)" stroke="#f97316" stroke-width="5"/><rect x="186" y="10" width="80" height="98" rx="9" fill="none" stroke="#fff" stroke-width="1.5" opacity=".45"/><rect x="205" y="44" width="30" height="25" rx="3" fill="none" stroke="#f97316" stroke-width="3.5" opacity=".95"/><path d="M196 22l32 74M232 16l-16 86" stroke="#fff" stroke-width="4" opacity=".12" stroke-linecap="round"/><ellipse cx="214" cy="112" rx="30" ry="10" fill="rgba(249,115,22,.2)"/><ellipse cx="214" cy="110" rx="30" ry="10" fill="none" stroke="#f97316" stroke-width="5.5"/><ellipse cx="214" cy="110" rx="30" ry="10" fill="none" stroke="#7c2d12" stroke-width="1.5" opacity=".6"/><g stroke="#e2e8f0" stroke-width="1.8" opacity=".85" fill="none"><path d="M188 110l6 38M240 110l-6 38M196 114l-4 34M232 114l4 34"/><path d="M192 122l44 24M236 122l-44 24M196 134l40 20M232 134l-40 20M200 146l28 14M228 146l-28 14"/><path d="M190 118l48 30M238 118l-48 30" opacity=".5"/></g><g class="art-ball"><circle cx="60" cy="158" r="26" fill="url(#accBall)" stroke="#7c2d12" stroke-width="3"/><ellipse cx="51" cy="148" rx="9" ry="5" fill="#fff" opacity=".35" transform="rotate(-25 51 148)"/><path d="M34 158h52M60 132c-11 9-11 43 0 52M60 132c11 9 11 43 0 52M40 142c12 8 28 8 40 0M40 174c12-8 28-8 40 0" stroke="#7c2d12" stroke-width="2.6" fill="none"/></g></svg>`,
bomb: `<svg viewBox="0 0 160 160" aria-hidden="true"><defs><radialGradient id="accBombBody" cx=".35" cy=".28" r="1"><stop offset="0" stop-color="#64748b"/><stop offset=".45" stop-color="#334155"/><stop offset="1" stop-color="#020617"/></radialGradient><linearGradient id="accFuseRope" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e7e5e4"/><stop offset="1" stop-color="#a8a29e"/></linearGradient></defs><ellipse cx="82" cy="146" rx="32" ry="9" fill="#000" opacity=".4"/><circle cx="80" cy="102" r="52" fill="url(#accBombBody)" stroke="#020617" stroke-width="5"/><ellipse cx="58" cy="74" rx="17" ry="24" fill="#cbd5e1" opacity=".16" transform="rotate(-18 58 74)"/><path d="M44 128c20 12 52 12 72 0" stroke="#0f172a" stroke-width="4" fill="none" opacity=".6"/><rect x="66" y="34" width="28" height="24" rx="7" fill="#b45309" stroke="#451a03" stroke-width="3"/><rect x="72" y="26" width="16" height="12" rx="4" fill="#78350f" stroke="#451a03" stroke-width="2.5"/><path d="M80 28c-8-16 8-26 18-20" fill="none" stroke="url(#accFuseRope)" stroke-width="5.5" stroke-linecap="round"/><circle class="art-spark" cx="100" cy="8" r="7" fill="#fde047"/><circle class="art-spark s2" cx="100" cy="8" r="13" fill="none" stroke="#f97316" stroke-width="2.5"/><circle cx="100" cy="8" r="3.2" fill="#fff"/><path d="M80 122l4.5 10 10 4.5-10 4.5-4.5 10-4.5-10-10-4.5 10-4.5z" fill="#fbbf24" opacity=".85"/></svg>`
};
function renderAccessoriesModal() {
const list = document.getElementById("accessoriesList");
if (!list) return;
const state = loadState();
list.innerHTML = "";
const owned = Array.isArray(state.ownedAccessories) ? state.ownedAccessories : [];
const equipped = state.equippedAccessory || "none";
ACCESSORIES.forEach(acc => {
const isOwned = owned.includes(acc.id);
const isEquipped = equipped === acc.id;
const card = document.createElement("div");
card.className = "accessory-card" + (isOwned ? " owned" : " locked") + (isEquipped ? " equipped" : "");
const art = document.createElement("div");
art.className = "accessory-art acc-art-" + acc.id;
art.innerHTML = ACCESSORY_ART_SVGS[acc.id] || "";
const info = document.createElement("div");
info.className = "accessory-info";
const nameEl = document.createElement("div");
nameEl.className = "accessory-name";
nameEl.textContent = acc.name;
const rarEl = document.createElement("div");
rarEl.className = "accessory-rarity rarity-" + acc.rarity.toLowerCase();
rarEl.textContent = acc.rarity;
const descEl = document.createElement("div");
descEl.className = "accessory-desc";
descEl.textContent = acc.desc;
info.appendChild(nameEl);
info.appendChild(rarEl);
info.appendChild(descEl);
const btn = document.createElement("button");
btn.className = "accessory-equip-btn" + (isEquipped ? " equipped" : "");
btn.textContent = isEquipped ? t("EQUIPAGGIATO ✓", "EQUIPPED ✓") : (isOwned ? t("EQUIPAGGIA", "EQUIP") : t("BLOCCATO — CASSA ULTRA", "LOCKED — ULTRA CHEST"));
btn.disabled = !isOwned && !isEquipped;
btn.addEventListener("click", () => {
const s = loadState();
s.ownedAccessories = Array.isArray(s.ownedAccessories) ? s.ownedAccessories : [];
if (isEquipped) {
s.equippedAccessory = "none";
} else {
if (!s.ownedAccessories.includes(acc.id)) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
showXpGainToast(t("Sbloccato nelle Casse Ultra Rare!", "Unlock it in Ultra Rare Chests!"));
return;
}
s.equippedAccessory = acc.id;
}
saveState(s);
if (window.ttCoreBridge) window.ttCoreBridge.playXpSound();
renderAccessoriesModal();
});
card.appendChild(art);
card.appendChild(info);
card.appendChild(btn);
list.appendChild(card);
});
}
function rollUltraChestReward(state) {
const r = Math.random();
if (r < 0.08 && (Number(state.ostrichTotems) || 0) < OSTRICH_TOTEM_MAX_STACK) {
state.ostrichTotems = (Number(state.ostrichTotems) || 0) + 1;
return { rarity: t("LEGGENDARIO", "LEGENDARY"), rarityClass: "rarity-legendary", name: t("TOTEM STRUZZO!", "OSTRICH TOTEM!"), desc: t("Drop potenziato della Cassa Ultra Rara!", "Boosted Ultra Rare Chest drop!") };
}
if (r < 0.38) {
const xpUltra = 30000 + Math.floor(Math.random() * 20001);
return { rarity: t("LEGGENDARIO", "LEGENDARY"), rarityClass: "rarity-legendary", name: t("JACKPOT ULTRA +" + xpUltra.toLocaleString("it-IT") + " XP!", "ULTRA JACKPOT +" + xpUltra.toLocaleString("en-US") + " XP!"), desc: t("XP massiccio della Cassa Ultra Rara!", "Massive Ultra Rare Chest XP!"), xpAmount: xpUltra };
}
if (r < 0.60) {
const xp = 25000 + Math.floor(Math.random() * 25001);
return { rarity: t("LEGGENDARIO", "LEGENDARY"), rarityClass: "rarity-legendary", name: t("JACKPOT ULTRA +" + xp.toLocaleString("it-IT") + " XP!", "ULTRA JACKPOT +" + xp.toLocaleString("en-US") + " XP!"), desc: t("XP massiccio della Cassa Ultra Rara!", "Massive Ultra Rare Chest XP!"), xpAmount: xp };
}
if (r < 0.82) {
state.reviveTokens = clampItemStack(state.reviveTokens + 2);
state.xp15Tokens = clampItemStack(state.xp15Tokens + 1);
return { rarity: t("EPICO", "EPIC"), rarityClass: "rarity-epic", name: t("ARSENALE +2 CONTINUA & +1 BOOST XP!", "ARSENAL +2 CONTINUE & +1 XP BOOST!"), desc: t("Ricompense potenziate Ultra Rara!", "Boosted Ultra Rare rewards!") };
}
const xp = 12000 + Math.floor(Math.random() * 8001);
state.luxuryChests = clampItemStack(state.luxuryChests + 1);
return { rarity: t("RARE", "RARE"), rarityClass: "rarity-rare", name: t("CASSA SFARZOSA + " + xp.toLocaleString("it-IT") + " XP!", "LUXURY CHEST + " + xp.toLocaleString("en-US") + " XP!"), desc: t("Ricompensa Ultra Rara!", "Ultra Rare reward!"), xpAmount: xp };
}
function rollLuxuryChestReward(state) {
const r = Math.random();
if (r < 0.015 && (Number(state.ostrichTotems) || 0) < OSTRICH_TOTEM_MAX_STACK) {
state.ostrichTotems = (Number(state.ostrichTotems) || 0) + 1;
return { rarity: t("LEGGENDARIO", "LEGENDARY"), rarityClass: "rarity-legendary", name: t("TOTEM STRUZZO!", "OSTRICH TOTEM!"), desc: t("Super mega raro! Max 5 nello zaino. Attivalo prima di giocare!", "Super mega rare! Max 5 in bag. Activate it before playing!") };
}
if (r < 0.03) {
return { rarity: t("LEGGENDARIO", "LEGENDARY"), rarityClass: "rarity-legendary", name: "+5,000 XP JACKPOT!", desc: t("Drop XP massimo rarissimo!", "Ultra-rare max XP drop!"), xpAmount: 5000 };
}
if (r < 0.07) {
state.xp2xTokens = clampItemStack(state.xp2xTokens + 1);
return { rarity: t("LEGGENDARIO", "LEGENDARY"), rarityClass: "rarity-legendary", name: t("RADDOPPIA 2X XP!", "2X XP DOUBLER!"), desc: t("Aggiunto allo Zaino (Max 10)!", "Added to Bag (Max 10)!") };
}
if (r < 0.15) {
state.reviveTokens = clampItemStack(state.reviveTokens + 1);
return { rarity: t("EPICO", "EPIC"), rarityClass: "rarity-epic", name: t("+1 CONTINUA PARTITA!", "+1 CONTINUE TOKEN!"), desc: t("Molto raro! Aggiunto allo Zaino!", "Very rare! Added to Bag!") };
}
if (r < 0.24) {
state.xp15Tokens = clampItemStack(state.xp15Tokens + 1);
return { rarity: t("EPICO", "EPIC"), rarityClass: "rarity-epic", name: t("BOOST +15% XP!", "+15% XP BOOSTER!"), desc: t("Molto raro! Aggiunto allo Zaino!", "Very rare! Added to Bag!") };
}
if (r < 0.62) {
const locked = NAME_STYLES_CATALOG.filter(s => !s.free && !state.unlockedStyles.includes(s.id));
if (locked.length > 0) {
const picked = locked[Math.floor(Math.random() * locked.length)];
state.unlockedStyles.push(picked.id);
return { rarity: picked.rarity, rarityClass: "rarity-" + picked.rarity.toLowerCase(), name: picked.category + ": " + picked.name, desc: t("Equipaggialo nel Profilo!", "Equip it in Profile!") };
}
}
const xpRoll = Math.random();
let xpWon = 250 + Math.floor(Math.random() * 551);
let rar = t("COMUNE", "COMMON");
let rarCls = "rarity-common";
if (xpRoll > 0.75) {
xpWon = 1000 + Math.floor(Math.random() * 1201);
rar = t("RARO", "RARE");
rarCls = "rarity-rare";
}
return { rarity: rar, rarityClass: rarCls, name: "+" + xpWon.toLocaleString("it-IT") + " XP", desc: t("XP bonus aggiunti!", "Bonus XP added!"), xpAmount: xpWon };
}
let chestSparkleTimer = null;
function stopChestSparkleMusic() {
if (chestSparkleTimer) { clearInterval(chestSparkleTimer); chestSparkleTimer = null; }
}
function startChestSparkleMusic() {
stopChestSparkleMusic();
if (!window.playSparkleNote) return;
const seq = [2093, 2637, 3136, 3520, 4186, 3520, 3136, 2637, 2093, 2637, 3136, 3520];
let i = 0;
chestSparkleTimer = setInterval(() => {
if (i >= seq.length * 2) { stopChestSparkleMusic(); return; }
window.playSparkleNote(seq[i % seq.length], 0.26, 0.095);
i++;
}, 165);
}
function spawnXpFlyCards(totalXP, originRect) {
const target = document.querySelector(".home-xp-fill") || document.querySelector(".home-xp-widget");
const tr = target ? target.getBoundingClientRect() : { left: window.innerWidth / 2, top: 34, width: 0, height: 0 };
const tx = tr.left + tr.width / 2;
const ty = tr.top + tr.height / 2;
const count = Math.min(9, Math.max(4, Math.round(totalXP / 4000)));
const per = Math.floor(totalXP / count);
let remaining = totalXP;
const ox = originRect.left + originRect.width / 2;
const oy = originRect.top + originRect.height / 2;
for (let i = 0; i < count; i++) {
const amt = i === count - 1 ? remaining : Math.min(per, remaining);
remaining -= amt;
const card = document.createElement("div");
card.className = "xp-fly-card";
card.style.left = ox + "px";
card.style.top = oy + "px";
card.style.setProperty("--dx", (tx - ox + (Math.random() * 60 - 30)) + "px");
card.style.setProperty("--dy", (ty - oy + (Math.random() * 40 - 20)) + "px");
card.style.animationDelay = (i * 0.1) + "s";
card.textContent = "+" + amt.toLocaleString("it-IT") + " XP";
document.body.appendChild(card);
const idx = i;
card.addEventListener("animationend", () => {
if (card.parentNode) card.remove();
if (window.playSynthEffect) window.playSynthEffect("tick");
if (idx === count - 1) grantBonusXPAnimated(totalXP, "+" + totalXP.toLocaleString("it-IT") + " XP!");
}, { once: true });
}
}
function openChestModal(kind) {
const isUltra = kind === "ultra";
const chestField = isUltra ? "ultraChests" : "luxuryChests";
const modal = document.getElementById("chestOpenModal");
const box = document.getElementById("chestVisualBox");
const rewDisplay = document.getElementById("chestRewardDisplay");
const openBtn = document.getElementById("openChestActionBtn");
const closeBtn = document.getElementById("closeChestActionBtn");
if (!modal) return;
const tagEl = modal.querySelector(".luxury-chest-tag");
if (tagEl) tagEl.textContent = isUltra ? t("CASSA ULTRA RARA", "ULTRA RARE CHEST") : t("CASSA SFARZOSA", "LUXURY CHEST");
const cardEl = modal.querySelector(".luxury-chest-card");
if (cardEl) cardEl.classList.toggle("ultra-chest-card", isUltra);
box.className = "luxury-chest-box" + (isUltra ? " ultra-chest-box" : "");
box.dataset.rarity = isUltra ? "legendary" : "rare";
rewDisplay.style.display = "none";
openBtn.style.display = "block";
openBtn.textContent = isUltra ? t("APRI CASSA ULTRA!", "OPEN ULTRA CHEST!") : t("APRI CASSA!", "OPEN CHEST!");
closeBtn.style.display = "none";
modal.querySelectorAll(".chest-prize-reveal").forEach(el => el.remove());
modal.style.display = "flex";
openBtn.onclick = () => {
const state = loadState();
if ((state[chestField] || 0) <= 0) return;
if (window.ttCoreBridge) window.ttCoreBridge.playChestOpen();
if (window.stopHomeSymphony) window.stopHomeSymphony();
startChestSparkleMusic();
state[chestField] = (state[chestField] || 0) - 1;
const prize = isUltra ? rollUltraChestReward(state) : rollLuxuryChestReward(state);
box.dataset.rarity = prize.rarityClass.replace("rarity-", "");
saveState(state);
openBtn.style.display = "none";
box.classList.add("chest-shaking");
const chestCard = modal.querySelector(".luxury-chest-card");
if (chestCard) chestCard.classList.add("shake-hard");
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
if (window.playSynthEffect) {
setTimeout(() => window.playSynthEffect("tick"), 180);
setTimeout(() => window.playSynthEffect("tick"), 400);
setTimeout(() => window.playSynthEffect("tick"), 600);
}
try { if (navigator.vibrate) navigator.vibrate(35); } catch (e) {}
setTimeout(() => {
box.classList.remove("chest-shaking");
if (chestCard) chestCard.classList.remove("shake-hard");
box.classList.add("chest-opened");
const chestRect = box.getBoundingClientRect();
const chestX = chestRect.left + chestRect.width / 2;
const chestY = chestRect.top + chestRect.height / 2;
const rarityEffects = {
    "rarity-common": { color: "#cbd5e1", count: 10, power: 0.8, sound: "common" },
    "rarity-rare": { color: "#38bdf8", count: 14, power: 0.95, sound: "rare" },
    "rarity-epic": { color: "#c084fc", count: 22, power: 1.1, sound: "epic" },
    "rarity-legendary": { color: "#facc15", count: 30, power: 1.25, sound: "legendary" }
};
const rarityEffect = rarityEffects[prize.rarityClass] || rarityEffects["rarity-common"];
const isBigPrize = prize.rarityClass === "rarity-epic" || prize.rarityClass === "rarity-legendary";
const stage = box.closest(".realistic-chest-stage") || box.parentElement;
const prizeEl = document.createElement("div");
prizeEl.className = "chest-prize-reveal " + (prize.rarityClass || "rarity-common");
prizeEl.innerHTML = CHEST_PRIZE_ICONS[chestPrizeIcon(prize)] || CHEST_PRIZE_ICONS.star;
if (stage) stage.appendChild(prizeEl);
setTimeout(() => { if (prizeEl.parentNode) prizeEl.remove(); }, 2600);
spawnImpactBurst(chestX, chestY, rarityEffect.color, rarityEffect.count + (isBigPrize ? 14 : 0), rarityEffect.power + (isBigPrize ? 0.25 : 0));
setTimeout(() => {
spawnImpactBurst(chestX, chestY, "#ffffff", Math.round(rarityEffect.count * 0.6), rarityEffect.power * 0.9);
}, 220);
if (window.ttCoreBridge) window.ttCoreBridge.playChestRarity(rarityEffect.sound);
if (window.playSynthEffect) window.playSynthEffect("whoosh");
if (isBigPrize) {
try { playSynthEffect("gold"); } catch (e) {}
try { playSynthEffect("surge"); } catch (e) {}
cgHappyTime();
if (window.timeTapFx) {
const epicChest = prize.rarityClass === "rarity-epic";
window.timeTapFx.milestone(chestX, chestY, epicChest ? "EPIC!" : "LEGENDARY!", epicChest ? "#c084fc" : "#ffd84c", 1.2);
}
}
triggerWorldFlash("#ffe27a", 0.28);
setTimeout(() => {
const rarEl = document.getElementById("chestRewardRarity");
const nameEl = document.getElementById("chestRewardName");
const descEl = document.getElementById("chestRewardDesc");
if (rarEl) { rarEl.textContent = prize.rarity; rarEl.className = "rarity-badge " + prize.rarityClass; }
if (nameEl) { nameEl.textContent = prize.name; nameEl.classList.remove("prize-pop"); void nameEl.offsetWidth; nameEl.classList.add("prize-pop"); }
if (descEl) descEl.textContent = prize.desc;
rewDisplay.style.display = "flex";
closeBtn.style.display = "block";
if (prize.xpAmount) spawnXpFlyCards(prize.xpAmount, chestRect);
else {
if (window.ttCoreBridge) window.ttCoreBridge.playNewRecord();
if (window.playSynthEffect) window.playSynthEffect("equip");
}
if (window.ttCoreBridge) window.ttCoreBridge.fireworks(document.getElementById("chestFireworksContainer"));
updateAllAlertDots();
renderInventoryModal();
}, 550);
}, 750);
};
closeBtn.onclick = () => {
stopChestSparkleMusic();
if (window.startHomeSymphony) window.startHomeSymphony();
modal.style.display = "none";
};
}
function openLuxuryChestModal() { openChestModal("luxury"); }
function openUltraChestModal() { openChestModal("ultra"); }
function insertEmojiAtCursorInName(inputEl, emojiChar, previewEl) {
if (!inputEl) return;
const start = inputEl.selectionStart ?? inputEl.value.length;
const end = inputEl.selectionEnd ?? inputEl.value.length;
const current = inputEl.value;
inputEl.value = current.slice(0, start) + emojiChar + current.slice(end);
const newPos = start + emojiChar.length;
inputEl.focus();
inputEl.setSelectionRange(newPos, newPos);
if (previewEl) {
const state = loadState();
const symItem = NAME_STYLES_CATALOG.find(s => s.id === state.equippedSymbol);
previewEl.textContent = (symItem ? symItem.prefix : "") + (inputEl.value || "PLAYER");
}
}
function renderNameCustomModal() {
const state = loadState();
const rawUsername = localStorage.getItem("timeTapUsername") || "PLAYER";
const preview = document.getElementById("nameCustomPreview");
const container = document.getElementById("nameStylesContainer");
const previewCard = preview ? preview.parentElement : null;
if (previewCard) {
let editorWrap = document.getElementById("customNameEmojiEditorWrap");
if (!editorWrap) {
editorWrap = document.createElement("div");
editorWrap.id = "customNameEmojiEditorWrap";
editorWrap.className = "custom-name-emoji-editor";
const editorInput = document.createElement("input");
editorInput.id = "customNameLiveInput";
editorInput.type = "text";
editorInput.maxLength = 32;
editorInput.className = "profile-input small-profile-input";
const emojiLabel = document.createElement("div");
emojiLabel.id = "customEmojiHelperLabel";
emojiLabel.className = "emoji-bar-label";
const emojiRow = document.createElement("div");
emojiRow.id = "customModalEmojiRow";
emojiRow.className = "unlocked-emoji-picker-row";
const saveCustomNameBtn = document.createElement("button");
saveCustomNameBtn.type = "button";
saveCustomNameBtn.className = "action-green-btn mini-action-btn";
saveCustomNameBtn.textContent = t("SALVA NOME", "SAVE NAME");
saveCustomNameBtn.addEventListener("click", () => {
const updated = editorInput.value.trim().replace(/\s+/g, " ").slice(0, 32);
if (updated.length < 2) return;
const oldName = localStorage.getItem("timeTapUsername") || "";
if (window.ttCoreBridge && window.ttCoreBridge.setPlayerUsername) {
window.ttCoreBridge.setPlayerUsername(updated, oldName);
} else {
localStorage.setItem("timeTapUsername", updated);
}
if (window.ttCoreBridge) {
window.ttCoreBridge.playXpSound();
}
applyAllCosmetics();
renderNameCustomModal();
showXpGainToast(t("NOME AGGIORNATO!", "NAME UPDATED!"));
});
editorInput.addEventListener("input", () => {
if (preview) {
const freshState = loadState();
const symItem = NAME_STYLES_CATALOG.find(s => s.id === freshState.equippedSymbol);
preview.textContent = (symItem ? symItem.prefix : "") + (editorInput.value || "PLAYER");
}
});
editorWrap.appendChild(editorInput);
editorWrap.appendChild(emojiLabel);
editorWrap.appendChild(emojiRow);
editorWrap.appendChild(saveCustomNameBtn);
previewCard.appendChild(editorWrap);
}
const liveInput = document.getElementById("customNameLiveInput");
const emojiLabel = document.getElementById("customEmojiHelperLabel");
const emojiRow = document.getElementById("customModalEmojiRow");
if (liveInput) liveInput.value = rawUsername;
if (emojiRow) {
emojiRow.innerHTML = "";
const unlockedSymbols = NAME_STYLES_CATALOG.filter(
s => s.category === "SYMBOL" && (s.free || state.unlockedStyles.includes(s.id))
);
if (emojiLabel) {
emojiLabel.textContent = unlockedSymbols.length > 0
? t("TOCCA UN'EMOJI PER INSERIRLA OVUNQUE NEL NOME:", "TAP AN EMOJI TO INSERT ANYWHERE IN YOUR NAME:")
: t("SBLOCCA EMOJI DALLE CASSE PER INSERIRLE NEL NOME!", "UNLOCK EMOJIS FROM CHESTS TO INSERT INTO YOUR NAME!");
}
unlockedSymbols.forEach(sym => {
const cleanEmoji = sym.prefix.trim();
const pill = document.createElement("button");
pill.type = "button";
pill.className = "emoji-insert-pill";
pill.textContent = cleanEmoji;
pill.title = sym.name;
pill.addEventListener("click", () => {
insertEmojiAtCursorInName(liveInput, cleanEmoji, preview);
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
});
emojiRow.appendChild(
pill);
});
}
}
if (preview) {
const symItem = NAME_STYLES_CATALOG.find(s => s.id === state.equippedSymbol);
const colItem = NAME_STYLES_CATALOG.find(s => s.id === state.equippedColor);
const fontItem = NAME_STYLES_CATALOG.find(s => s.id === state.equippedFont);
preview.textContent = (symItem ? symItem.prefix : "") + rawUsername;
preview.className = "name-custom-preview";
if (colItem && colItem.cssClass) preview.classList.add(colItem.cssClass);
if (fontItem && fontItem.cssClass) preview.classList.add(fontItem.cssClass);
}
if (!container) return;
container.innerHTML = "";
NAME_STYLES_CATALOG.forEach(item => {
const isUnlocked = item.free || state.unlockedStyles.includes(item.id);
const isEquipped =
(item.category === "COLOR" && state.equippedColor === item.id) ||
(item.category === "FONT" && state.equippedFont === item.id) ||
(item.category === "SYMBOL" && state.equippedSymbol === item.id);
const card = document.createElement("div");
card.className = "style-option-card" + (isEquipped ? " equipped-style" : (!isUnlocked ? " locked-style" : ""));
const rar = document.createElement("span");
rar.className = "rarity-badge rarity-" + item.rarity.toLowerCase();
rar.textContent = item.category + " • " + item.rarity;
const sample = document.createElement("div");
sample.className = "style-sample-text " + (item.cssClass || "");
sample.textContent = item.prefix ? (item.prefix + item.name) : item.name;
const btn = document.createElement("button");
btn.className = "item-action-btn";
if (!isUnlocked) {
btn.textContent = t("NELLE CASSE", "IN CHESTS");
btn.classList.add("locked-action-btn");
btn.setAttribute("aria-disabled", "true");
btn.addEventListener("click", () => {
    if (window.ttCoreBridge) window.ttCoreBridge.playError();
});
} else if (isEquipped) {
btn.textContent = t("EQUIPAGGIATO", "EQUIPPED");
btn.disabled = true;
} else {
btn.textContent = t("EQUIPAGGIA", "EQUIP");
btn.addEventListener("click", () => {
const fresh = loadState();
if (item.category === "COLOR") fresh.equippedColor = item.id;
else if (item.category === "FONT") fresh.equippedFont = item.id;
else if (item.category === "SYMBOL") fresh.equippedSymbol = item.id;
saveState(fresh);
applyAllCosmetics();
if (window.ttCoreBridge) {
window.ttCoreBridge.playClick();
if (window.ttCoreBridge.syncCloudNow) window.ttCoreBridge.syncCloudNow();
}
renderNameCustomModal();
});
}
card.appendChild(rar);
card.appendChild(sample);
card.appendChild(btn);
container.appendChild(card);
});
}
function createPromptChoiceBtn(className, labelText, qtyBadgeText, onClickHandler) {
const btn = document.createElement("button");
btn.className = "postgame-choice-item-btn " + className;
const leftSpan = document.createElement("span");
leftSpan.textContent = labelText;
const rightSpan = document.createElement("span");
rightSpan.textContent = qtyBadgeText;
btn.appendChild(leftSpan);
btn.appendChild(rightSpan);
btn.onclick = onClickHandler;
return btn;
}
function showPostGameConsumablePrompt(runScore, secondChanceAlreadyUsed) {
const promptOverlay = postGameItemPromptModal;
const listEl = document.getElementById("postGamePromptItemsList");
const noBtn = document.getElementById("postGamePromptNoBtn");
if (!promptOverlay || !listEl || !noBtn) return;
const state = loadState();
const canReviveToken = !secondChanceAlreadyUsed && runScore > 0 && state.reviveTokens > 0;
const canReviveAd = !secondChanceAlreadyUsed && runScore > 0;
const canXp15Token = state.xp15Tokens > 0;
const canXp2xToken = state.xp2xTokens > 0;
const canXp2xAd = runScore > 0;
if (!canReviveToken && !canReviveAd && !canXp15Token && !canXp2xToken && !canXp2xAd) {
promptOverlay.style.display = "none";
return;
}
listEl.innerHTML = "";
if (canReviveToken) {
listEl.appendChild(createPromptChoiceBtn("revive-btn-style", t("SÌ: CONTINUA (+3.0s)", "YES: CONTINUE (+3.0s)"), "x" + state.reviveTokens, () => {
const s = loadState();
if (s.reviveTokens <= 0) return;
s.reviveTokens -= 1;
saveState(s);
promptOverlay.style.display = "none";
if (window.ttCoreBridge) window.ttCoreBridge.reviveRun();
}));
} else if (canReviveAd) {
listEl.appendChild(createPromptChoiceBtn("revive-btn-style", t("🎬 VIDEO: CONTINUA (+3.0s)", "🎬 WATCH AD: CONTINUE (+3.0s)"), "FREE", () => {
if (window.ttCoreBridge && window.ttCoreBridge.showRewardedAd) {
window.ttCoreBridge.showRewardedAd(() => {
promptOverlay.style.display = "none";
window.ttCoreBridge.reviveRun();
});
}
}));
}
if (canXp15Token) {
listEl.appendChild(createPromptChoiceBtn("xp15-btn-style", t("SÌ: USA BOOST +15% XP", "YES: USE +15% XP BOOST"), "x" + state.xp15Tokens, () => {
const s = loadState();
if (s.xp15Tokens <= 0) return;
s.xp15Tokens -= 1;
saveState(s);
promptOverlay.style.display = "none";
if (window.ttCoreBridge) {
const added = window.ttCoreBridge.applyRunXpMultiplier(1.15);
window.ttCoreBridge.playXpSound();
showXpGainToast("+" + added.toLocaleString("it-IT") + " BONUS XP!");
}
}));
}
if (canXp2xToken) {
listEl.appendChild(createPromptChoiceBtn("xp2x-btn-style", t("SÌ: USA RADDOPPIA 2X XP", "YES: USE 2X XP DOUBLER"), "x" + state.xp2xTokens, () => {
const s = loadState();
if (s.xp2xTokens <= 0) return;
s.xp2xTokens -= 1;
saveState(s);
promptOverlay.style.display = "none";
if (window.ttCoreBridge) {
const added = window.ttCoreBridge.applyRunXpMultiplier(2.0);
window.ttCoreBridge.playXpSound();
showXpGainToast("2X XP! +" + added.toLocaleString("it-IT") + " XP!");
}
}));
} else if (canXp2xAd) {
listEl.appendChild(createPromptChoiceBtn("xp2x-btn-style", t("🎬 VIDEO: RADDOPPIA 2X XP", "🎬 WATCH AD: 2X XP"), "FREE", () => {
if (window.ttCoreBridge && window.ttCoreBridge.showRewardedAd) {
window.ttCoreBridge.showRewardedAd(() => {
promptOverlay.style.display = "none";
const added = window.ttCoreBridge.applyRunXpMultiplier(2.0);
window.ttCoreBridge.playXpSound();
showXpGainToast("2X XP! +" + added.toLocaleString("it-IT") + " XP!");
});
}
}));
}
noBtn.onclick = () => {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
promptOverlay.style.display = "none";
};
promptOverlay.style.display = "flex";
}
function triggerComboExplosion180(comboValue) {
const gameEl = document.getElementById("game");
if (!gameEl) return;
const tier = Math.floor(comboValue / 180);
spawnImpactBurst(window.innerWidth / 2, window.innerHeight / 2, "#ffd84c", 42, 1.35);
triggerWorldFlash("#fff0a0", 0.3);
const flash = document.createElement("div");
flash.className = "combo-explosion-flash";
gameEl.appendChild(flash);
setTimeout(() => flash.remove(), 650);
triggerScreenShake(6);
const banner = document.createElement("div");
banner.className = "combo-explosion-banner";
banner.textContent = "COMBO " + comboValue + " x" + tier + "!";
gameEl.appendChild(banner);
setTimeout(() => banner.remove(), 1400);
const colors = ["#fde047", "#ef4444", "#fb923c", "#38bdf8", "#a855f7", "#ffffff"];
const particleCount = Math.min(48, 24 + tier * 6);
const frag = document.createDocumentFragment();
for (let i = 0; i < particleCount; i++) {
const p = document.createElement("span");
p.className = "explosion-shard";
const sz = (8 + Math.random() * 8).toFixed(0) + "px";
const col = colors[Math.floor(Math.random() * colors.length)];
p.style.width = sz;
p.style.height = sz;
p.style.background = col;
p.style.left = "50%";
p.style.top = "50%";
const angle = (Math.PI * 2 * i) / particleCount + (Math.random() * 0.2);
const dist = 110 + Math.random() * 210;
p.style.setProperty("--dx", (Math.cos(angle) * dist) + "px");
p.style.setProperty("--dy", (Math.sin(angle) * dist) + "px");
frag.appendChild(p);
setTimeout(() => { if (p.parentNode) p.remove(); }, 750);
}
gameEl.appendChild(frag);
}
let cachedTopRecordPlayers = [];
let cachedTopComboPlayers = [];
let nearRecordToastShown = false;
let nearComboToastShown = false;
async function fetchRivalsLeaderboard() {
const myName = localStorage.getItem("timeTapUsername") || "";
const platFilter = isDesktopDevice ? "pc" : "mobile";
try {
const [resRec, resCom] = await Promise.all([
fetch(SUPABASE_URL + "/rest/v1/players?select=username,record&platform=eq." + platFilter + "&order=record.desc&limit=60", {
headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + SUPABASE_KEY }
}),
fetch(SUPABASE_URL + "/rest/v1/players?select=username,best_combo&platform=eq." + platFilter + "&order=best_combo.desc&limit=60", {
headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + SUPABASE_KEY }
})
]);
if (resRec.ok) {
const rows = await resRec.json();
cachedTopRecordPlayers = rows.filter(r => r.username && r.username !== myName && Number(r.record) > 0);
}
if (resCom.ok) {
const rows = await resCom.json();
cachedTopComboPlayers = rows.filter(r => r.username && r.username !== myName && Number(r.best_combo) > 0);
}
} catch (e) {}
}
function showRivalInGameToast(text, spokenPhrase) {
const gameEl = document.getElementById("game");
if (!gameEl) return;
const existing = document.getElementById("rivalInGameAlert");
if (existing) existing.remove();
const toast = document.createElement("div");
toast.id = "rivalInGameAlert";
toast.className = "rival-ingame-toast";
toast.textContent = text;
gameEl.appendChild(toast);
if (window.ttCoreBridge) {
window.ttCoreBridge.playNewRecord();
if (spokenPhrase) window.ttCoreBridge.speak(spokenPhrase);
}
setTimeout(() => { if (toast.parentNode) toast.remove(); }, 2600);
}
function findNextRivalAbove(list, field, currentVal) {
for (let i = list.length - 1; i >= 0; i--) {
const val = Number(list[i][field] || 0);
if (val > currentVal) {
return { username: list[i].username, value: val, diff: val - currentVal };
}
}
return null;
}
window.ttProgressionEngine = {
syncLevelMilestones,
applyAllCosmetics,
claimDailyGift() {
const state = loadState();
const today = getTodayDateKey();
if (state.lastDailyClaimDate === today) return false;
state.lastDailyClaimDate = today;
saveState(state);
updateAllAlertDots();
grantBonusXPAnimated(10000, "+10,000 DAILY XP!");
renderMissionsModal();
return true;
},
attachEmojiPicker(targetContainer, inputEl) {
if (!targetContainer || !inputEl) return;
targetContainer.innerHTML = "";
const state = loadState();
const unlockedSymbols = NAME_STYLES_CATALOG.filter(
s => s.category === "SYMBOL" && (s.free || state.unlockedStyles.includes(s.id))
);
if (unlockedSymbols.length === 0) return;
const row = document.createElement("div");
row.className = "unlocked-emoji-picker-row";
unlockedSymbols.forEach(sym => {
const cleanEmoji = sym.prefix.trim();
const pill = document.createElement("button");
pill.type = "button";
pill.className = "emoji-insert-pill";
pill.textContent = cleanEmoji;
pill.addEventListener("click", () => {
insertEmojiAtCursorInName(inputEl, cleanEmoji, null);
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
});
row.appendChild(pill);
});
targetContainer.appendChild(row);
},
getOstrichTotems() {
const s = loadState();
return Number(s.ostrichTotems) || 0;
},
consumeOstrichTotem() {
const s = loadState();
if ((Number(s.ostrichTotems) || 0) <= 0) return false;
s.ostrichTotems = Math.min(OSTRICH_TOTEM_MAX_STACK, Math.max(0, (Number(s.ostrichTotems) || 0) - 1));
saveState(s);
updateAllAlertDots();
renderInventoryModal();
return true;
},
getEquippedAccessory() {
const s = loadState();
const id = s.equippedAccessory || "none";
if (id !== "none" && !(Array.isArray(s.ownedAccessories) && s.ownedAccessories.includes(id))) return "none";
return id;
},
isAccessoryOwned(accessoryId) {
if (!ACCESSORY_IDS.includes(accessoryId)) return false;
const s = loadState();
return Array.isArray(s.ownedAccessories) && s.ownedAccessories.includes(accessoryId);
},
equipAccessory(accessoryId) {
const s = loadState();
if (accessoryId === "none") {
s.equippedAccessory = "none";
saveState(s);
return true;
}
if (!ACCESSORY_IDS.includes(accessoryId)) return false;
if (!(Array.isArray(s.ownedAccessories) && s.ownedAccessories.includes(accessoryId))) return false;
s.equippedAccessory = accessoryId;
saveState(s);
return true;
},
onRunStart() {
nearRecordToastShown = false;
nearComboToastShown = false;
fetchRivalsLeaderboard();
},
onGreenHit(currentScore, currentCombo) {
if (currentCombo > 0 && currentCombo % 180 === 0) triggerComboExplosion180(currentCombo);
const mySavedBestCombo = Number(localStorage.getItem("bestCombo")) || 0;
const effectiveCombo = Math.max(mySavedBestCombo, currentCombo);
if (!nearComboToastShown && cachedTopComboPlayers.length > 0) {
const nextComboRival = findNextRivalAbove(cachedTopComboPlayers, "best_combo", effectiveCombo);
if (nextComboRival && nextComboRival.diff <= 50 && currentCombo > mySavedBestCombo - 50) {
nearComboToastShown = true;
showRivalInGameToast("ONLY " + nextComboRival.diff + " COMBO TO PASS " + formatTimeTapUsername(nextComboRival.username) + "!", "Only " + nextComboRival.diff + " combo left to pass " + formatTimeTapUsername(nextComboRival.username) + "!");
}
}
const mySavedRecord = Number(localStorage.getItem("record")) || 0;
const effectiveScore = Math.max(mySavedRecord, currentScore);
if (!nearRecordToastShown && cachedTopRecordPlayers.length > 0) {
const nextRecRival = findNextRivalAbove(cachedTopRecordPlayers, "record", effectiveScore);
if (nextRecRival && nextRecRival.diff <= 1500 && currentScore > mySavedRecord - 1500) {
nearRecordToastShown = true;
showRivalInGameToast("ONLY " + nextRecRival.diff.toLocaleString("it-IT") + " PTS TO PASS " + formatTimeTapUsername(nextRecRival.username) + "!", "Almost passed " + formatTimeTapUsername(nextRecRival.username) + "!");
}
}
},
onRunEnd(runScore, runMaxCombo, secondChanceAlreadyUsed) {
const state = loadState();
const weeklyMinThreshold = scaleMissionTarget(800000);
state.weeklyGames += 1;
if (runScore > (state.weeklyBestScore || 0)) state.weeklyBestScore = runScore;
if (runScore >= weeklyMinThreshold) {
state.weekly800kGames = (state.weekly800kGames || 0) + 1;
}
state.monthlyGames += 1;
state.monthlyTotalScore += runScore;
if (runMaxCombo > state.monthlyBestCombo) state.monthlyBestCombo = runMaxCombo;
if (runScore > state.monthlyBestScore) state.monthlyBestScore = runScore;
saveState(state);
updateAllAlertDots();
const summaryBox = document.getElementById("rivalSummaryBox");
if (summaryBox) {
const bestRecEver = Math.max(Number(localStorage.getItem("record")) || 0, runScore);
const bestComEver = Math.max(Number(localStorage.getItem("bestCombo")) || 0, runMaxCombo);
const recRival = findNextRivalAbove(cachedTopRecordPlayers, "record", bestRecEver);
const comRival = findNextRivalAbove(cachedTopComboPlayers, "best_combo", bestComEver);
const lines = [];
if (recRival) lines.push("NEXT RECORD RIVAL (" + formatTimeTapUsername(recRival.username) + "): -" + recRival.diff.toLocaleString("it-IT") + " PTS");
if (comRival) lines.push("NEXT COMBO RIVAL (" + formatTimeTapUsername(comRival.username) + "): -" + comRival.diff.toLocaleString("it-IT") + " COMBO");
if (lines.length > 0) {
summaryBox.innerText = lines.join("\n");
summaryBox.style.display = "block";
} else {
summaryBox.style.display = "none";
}
}
const revBtn = document.getElementById("useReviveTokenBtn");
const xp15Btn = document.getElementById("useXp15TokenBtn");
const xp2xBtn = document.getElementById("useXp2xTokenBtn");
if (revBtn) revBtn.style.display = "none";
if (xp15Btn) xp15Btn.style.display = "none";
if (xp2xBtn) xp2xBtn.style.display = "none";
showPostGameConsumablePrompt(runScore, secondChanceAlreadyUsed);
}
};
const claimDailyXpBtn = document.getElementById("claimDailyXpBtn");
if (claimDailyXpBtn) {
claimDailyXpBtn.addEventListener("click", () => {
const state = loadState();
const today = getTodayDateKey();
if (state.lastDailyClaimDate === today) return;
state.lastDailyClaimDate = today;
saveState(state);
updateAllAlertDots();
grantBonusXPAnimated(10000, "+10,000 DAILY XP!");
renderMissionsModal();
});
}
/* ---- DAILY SPIN: ruota premio giornaliero sulla home ---- */
const dailySpinOverlay = document.getElementById("dailySpinOverlay");
const dswWheel = document.getElementById("dswWheel");
const dswResult = document.getElementById("dswResult");
const dswSpinBtn = document.getElementById("dswSpinBtn");
const dswCloseBtn = document.getElementById("dswCloseBtn");
let dswSpinning = false;
const DSW_ICONS = ["🎁", "⭐", "⚡", "💎", "❤️", "🕐", "💰", "🔔"];
function buildDailyWheel() {
if (!dswWheel || dswWheel.childElementCount) return;
const size = dswWheel.clientWidth || 300;
const radius = size / 2 - 48;
DSW_ICONS.forEach((ic, i) => {
const a = i * 45;
const el = document.createElement("div");
el.className = "dsw-ico";
el.style.transform = "rotate(" + a + "deg) translateY(" + (-radius) + "px) rotate(" + (-a) + "deg)";
el.textContent = ic;
const lb = document.createElement("span");
lb.textContent = "10K XP";
el.appendChild(lb);
dswWheel.appendChild(el);
});
}
function openDailySpin() {
const state = loadState();
const today = getTodayDateKey();
if (state.lastDailyClaimDate === today) {
showXpGainToast("DAILY GIFT ALREADY CLAIMED — COME BACK TOMORROW!");
return;
}
if (dailySpinOverlay) dailySpinOverlay.style.display = "flex";
if (dswResult) { dswResult.className = "dsw-result"; dswResult.innerHTML = ""; }
if (dswSpinBtn) { dswSpinBtn.disabled = false; dswSpinBtn.textContent = "SPIN!"; }
buildDailyWheel();
if (window.playSynthEffect) window.playSynthEffect("whoosh");
}
function startDailySpin() {
if (dswSpinning || !dswWheel) return;
dswSpinning = true;
if (dswSpinBtn) dswSpinBtn.disabled = true;
if (dswResult) { dswResult.className = "dsw-result"; dswResult.innerHTML = ""; }
const land = 22.5 + 45 * Math.floor(Math.random() * 8);
const dur = 4200;
dswWheel.style.transition = "none";
dswWheel.style.transform = "rotate(0deg)";
void dswWheel.offsetWidth;
dswWheel.style.transition = "transform " + dur + "ms cubic-bezier(0.15, 0.85, 0.2, 1)";
dswWheel.style.transform = "rotate(" + (6 * 360 + land) + "deg)";
const tickInt = setInterval(() => { if (window.playSynthEffect) window.playSynthEffect("tick"); }, 140);
setTimeout(() => { clearInterval(tickInt); finishDailySpin(); }, dur + 80);
}
function finishDailySpin() {
dswSpinning = false;
if (window.playSynthEffect) { window.playSynthEffect("whoosh"); setTimeout(() => { if (window.playSynthEffect) window.playSynthEffect("surge"); }, 140); }
const stage = document.querySelector(".dsw-stage");
if (stage) {
const r = stage.getBoundingClientRect();
const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
if (window.spawnImpactBurst) window.spawnImpactBurst(cx, cy, "#fde047", 30, 1.2);
if (window.timeTapFx && window.timeTapFx.burst) window.timeTapFx.burst(cx, cy, "#fde047", 42, 1.3);
spawnDailyConfetti(cx, cy);
}
if (dswResult) {
dswResult.innerHTML = '<div class="dsw-result-card"><div class="dsw-result-amount">+10,000 XP</div><div class="dsw-result-label">DAILY GIFT</div></div>';
dswResult.className = "dsw-result show";
}
if (window.ttProgressionEngine && window.ttProgressionEngine.claimDailyGift) {
window.ttProgressionEngine.claimDailyGift();
}
if (dswSpinBtn) { dswSpinBtn.disabled = true; dswSpinBtn.textContent = "COLLECTED!"; }
}
function spawnDailyConfetti(cx, cy) {
const colors = ["#fde047", "#22d3ee", "#a78bfa", "#f472b6", "#4ade80", "#fb923c"];
for (let i = 0; i < 30; i++) {
const c = document.createElement("i");
c.className = "dsw-confetti";
c.style.left = cx + "px";
c.style.top = cy + "px";
c.style.background = colors[i % colors.length];
c.style.setProperty("--dx", (Math.random() * 380 - 190) + "px");
c.style.setProperty("--dy", (-(50 + Math.random() * 240)) + "px");
document.body.appendChild(c);
setTimeout(() => c.remove(), 1700);
}
}
if (dswSpinBtn) dswSpinBtn.addEventListener("click", () => {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
startDailySpin();
});
if (dswCloseBtn) dswCloseBtn.addEventListener("click", () => {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
if (dailySpinOverlay) dailySpinOverlay.style.display = "none";
});
document.addEventListener("click", (e) => {
if (e.target.closest("#homeDailyGiftBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
openDailySpin();
} else if (e.target.closest("#homeBonusChestBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
const bonusState = loadState();
if ((bonusState.ultraChests || 0) >= 10) {
showXpGainToast("ULTRA CHEST BAG FULL (MAX 10)");
} else if (window.ttCoreBridge && window.ttCoreBridge.showRewardedAd) {
window.ttCoreBridge.showRewardedAd(() => {
const fresh = loadState();
fresh.ultraChests = clampItemStack((fresh.ultraChests || 0) + 1);
saveState(fresh);
updateAllAlertDots();
if (window.playSynthEffect) window.playSynthEffect("gold");
showXpGainToast("+1 ULTRA RARE CHEST!");
}, () => {
showXpGainToast("AD SKIPPED — NO CHEST GRANTED");
});
} else {
showXpGainToast("VIDEO ADS NOT AVAILABLE");
}
} else if (e.target.closest("#homeFreeChestBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
const freeState = loadState();
if ((freeState.luxuryChests || 0) >= 10) {
showXpGainToast("CHEST BAG FULL (MAX 10)");
} else if (window.ttCoreBridge && window.ttCoreBridge.showRewardedAd) {
window.ttCoreBridge.showRewardedAd(() => {
const fresh = loadState();
fresh.luxuryChests = clampItemStack(fresh.luxuryChests + 1);
saveState(fresh);
updateAllAlertDots();
if (window.playSynthEffect) window.playSynthEffect("gold");
showXpGainToast("+1 LUXURY CHEST!");
}, () => {
showXpGainToast("AD SKIPPED — NO CHEST GRANTED");
});
} else {
showXpGainToast("VIDEO ADS NOT AVAILABLE");
}
} else if (e.target.closest("#missionsBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
if (window.ttCoreBridge) window.ttCoreBridge.playWhoosh();
renderMissionsModal();
const m = document.getElementById("missionsModal");
if (m) m.style.display = "flex";
} else if (e.target.closest("#closeMissionsBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
const m = document.getElementById("missionsModal");
if (m) m.style.display = "none";
} else if (e.target.closest("#inventoryBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
if (window.ttCoreBridge) window.ttCoreBridge.playWhoosh();
renderInventoryModal();
const inv = document.getElementById("inventoryModal");
if (inv) inv.style.display = "flex";
} else if (e.target.closest("#closeInventoryBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
const inv = document.getElementById("inventoryModal");
if (inv) inv.style.display = "none";
} else if (e.target.closest("#homeXpWidget") || e.target.closest("#bpEntryTag")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
if (window.ttCoreBridge) window.ttCoreBridge.playWhoosh();
renderBattlePass();
const bp = document.getElementById("battlePassModal");
if (bp) bp.style.display = "flex";
} else if (e.target.closest("#closeBattlePassBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
const bp = document.getElementById("battlePassModal");
if (bp) bp.style.display = "none";
} else if (e.target.closest("#openNameCustomBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
if (window.ttCoreBridge) window.ttCoreBridge.playWhoosh();
renderNameCustomModal();
const nc = document.getElementById("nameCustomModal");
if (nc) nc.style.display = "flex";
} else if (e.target.closest("#closeNameCustomBtn")) {
if (window.ttCoreBridge) window.ttCoreBridge.playClick();
const nc = document.getElementById("nameCustomModal");
if (nc) nc.style.display = "none";
}
});
document.addEventListener("click", (event) => {
const target = event.target;
if (!(target instanceof Element)) return;
if (target.matches("#pauseOverlay")) {
if (resumeBtn) resumeBtn.click();
return;
}
if (target.matches("#postGameItemPromptModal")) {
const noBtn = document.getElementById("postGamePromptNoBtn");
if (noBtn) noBtn.click();
return;
}
if (target.matches("#chestOpenModal")) {
const collectBtn = document.getElementById("closeChestActionBtn");
if (collectBtn && collectBtn.style.display !== "none") collectBtn.click();
return;
}
if (target.matches("#rankUpCelebration")) {
if (claimRankBtn) claimRankBtn.click();
return;
}
if (target.matches("#gameOverScreen")) {
if (homeBtn) homeBtn.click();
return;
}
if (target.matches(".modal-overlay, .fullscreen-modal")) {
target.style.display = "none";
}
});
applyAutoLanguageUI();
applyAllCosmetics();
updateAllAlertDots();
fetchRivalsLeaderboard();
})();
if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", initTimeTapGame);
} else {
initTimeTapGame();
}

/* Frecce di scorrimento per le schermate piene (touch, mouse, tastiera) */
(function initModalScrollArrows() {
    try {
        document.querySelectorAll(".fullscreen-modal").forEach(function (modal) {
            try {
                if (!modal || modal.dataset.scrollArrows === "1") return;
                var scroller = modal.querySelector(".missions-body") || modal.querySelector(".leaderboard-list-body") || modal;
                if (!scroller) return;
                var col = document.createElement("div");
                col.className = "scroll-arrow-col";
                col.innerHTML =
                    '<button type="button" class="scroll-arrow-btn scroll-arrow-up" aria-label="Scroll up">\u25B2</button>' +
                    '<button type="button" class="scroll-arrow-btn scroll-arrow-down" aria-label="Scroll down">\u25BC</button>';
                modal.appendChild(col);
                modal.dataset.scrollArrows = "1";
                var upBtn = col.querySelector(".scroll-arrow-up");
                var downBtn = col.querySelector(".scroll-arrow-down");
                function page() { return Math.max(120, scroller.clientHeight * 0.8); }
                function update() {
                    var canScroll = scroller.scrollHeight > scroller.clientHeight + 12;
                    col.classList.toggle("has-scroll", canScroll);
                    col.style.display = canScroll ? "flex" : "none";
                    upBtn.disabled = scroller.scrollTop <= 8;
                    downBtn.disabled = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 8;
                }
                upBtn.addEventListener("click", function (e) {
                    e.preventDefault(); e.stopPropagation();
                    scroller.scrollBy({ top: -page(), behavior: "smooth" });
                });
                downBtn.addEventListener("click", function (e) {
                    e.preventDefault(); e.stopPropagation();
                    scroller.scrollBy({ top: page(), behavior: "smooth" });
                });
                scroller.addEventListener("scroll", update, { passive: true });
                new MutationObserver(update).observe(scroller, { childList: true, subtree: true });
                window.addEventListener("resize", update);
                update();
            } catch (err) { /* ignore per-modal errors */ }
        });
    } catch (err) { /* ignore */ }
})();

/* Frecce orizzontali del Battle Pass — solo desktop */
(function initBattlePassNav() {
    try {
        if (!document.documentElement.hasAttribute("data-device-layout") ||
            document.documentElement.getAttribute("data-device-layout") !== "desktop") return;
        var modal = document.getElementById("battlePassModal");
        var scroller = modal && modal.querySelector("#battlePassTrack");
        if (!modal || !scroller || modal.dataset.bpNav === "1") return;
        modal.dataset.bpNav = "1";
        var wrap = document.createElement("div");
        wrap.className = "bp-nav-arrows";
        wrap.innerHTML =
            '<button type="button" class="bp-nav-btn bp-nav-left" aria-label="Scroll left">&#9664;</button>' +
            '<button type="button" class="bp-nav-btn bp-nav-right" aria-label="Scroll right">&#9654;</button>';
        modal.appendChild(wrap);
        var leftBtn = wrap.querySelector(".bp-nav-left");
        var rightBtn = wrap.querySelector(".bp-nav-right");
        function page() { return Math.max(160, scroller.clientWidth * 0.8); }
        function update() {
            var canScroll = scroller.scrollWidth > scroller.clientWidth + 12;
            wrap.style.display = canScroll ? "flex" : "none";
            leftBtn.disabled = scroller.scrollLeft <= 8;
            rightBtn.disabled = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 8;
        }
        leftBtn.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            scroller.scrollBy({ left: -page(), behavior: "smooth" });
        });
        rightBtn.addEventListener("click", function (e) {
            e.preventDefault(); e.stopPropagation();
            scroller.scrollBy({ left: page(), behavior: "smooth" });
        });
        scroller.addEventListener("scroll", update, { passive: true });
        new MutationObserver(update).observe(scroller, { childList: true, subtree: true });
        window.addEventListener("resize", update);
        update();
    } catch (err) { /* ignore */ }
})();

/* ---- HOME BLURRED GAME BACKDROP ---- */
(function initHomeGameBackdrop() {
    try {
        const menu = document.getElementById("menu");
        if (!menu || document.getElementById("homeGameBg")) return;
        const wrap = document.createElement("div");
        wrap.id = "homeGameBg";
        wrap.setAttribute("aria-hidden", "true");
        const colors = ["#22c55e", "#ef4444", "#fbbf24", "#38bdf8", "#a855f7", "#f472b6"];
        const labels = ["+100", "+250", "+500", "GO!", "x25", "+1K", "SWISH", "BANG", "+2K"];
        const N = 18;
        for (let i = 0; i < N; i++) {
            const b = document.createElement("div");
            b.className = "hgb-btn hgb-pop";
            const c = colors[i % colors.length];
            b.style.background = "radial-gradient(circle at 32% 28%, rgba(255,255,255,.85), " + c + " 55%, rgba(0,0,0,.35))";
            b.style.left = (6 + Math.random() * 88) + "%";
            b.style.top = (4 + Math.random() * 92) + "%";
            b.style.width = (46 + Math.random() * 60) + "px";
            b.style.height = b.style.width;
            b.style.animationDelay = (-Math.random() * 9) + "s";
            b.style.animationDuration = (7 + Math.random() * 7) + "s";
            const lb = document.createElement("span");
            lb.textContent = labels[i % labels.length];
            lb.style.fontSize = (10 + Math.random() * 8) + "px";
            b.appendChild(lb);
            wrap.appendChild(b);
        }
        for (let i = 0; i < 7; i++) {
            const ring = document.createElement("div");
            ring.className = "hgb-burst hgb-pop";
            ring.style.left = (10 + Math.random() * 80) + "%";
            ring.style.top = (10 + Math.random() * 80) + "%";
            ring.style.width = ring.style.height = (60 + Math.random() * 110) + "px";
            ring.style.borderColor = colors[i % colors.length];
            ring.style.animationDelay = (-Math.random() * 6) + "s";
            ring.style.animationDuration = (2.4 + Math.random() * 2.4) + "s";
            wrap.appendChild(ring);
        }
        menu.insertBefore(wrap, menu.firstChild);
    } catch (err) { /* ignore */ }
})();
