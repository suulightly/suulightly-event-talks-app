// State Management
let allNotes = []; // Raw notes fetched from server
let parsedUpdates = []; // Atom entries parsed into individual updates
let selectedUpdates = new Set(); // IDs of selected updates for multi-tweet mode
let currentFilterType = 'all';
let currentSearchQuery = '';
let currentShareMode = 'single'; // 'single' or 'multi'

// DOM Elements
const refreshBtn = document.getElementById('refreshBtn');
const refreshSpinner = document.getElementById('refreshSpinner');
const syncStatus = document.getElementById('syncStatus');
const searchInput = document.getElementById('searchInput');
const typeFilters = document.getElementById('typeFilters');
const feedTimeline = document.getElementById('feedTimeline');
const loader = document.getElementById('loader');
const errorAlert = document.getElementById('errorAlert');
const errorText = document.getElementById('errorText');
const retryBtn = document.getElementById('retryBtn');
const noResults = document.getElementById('noResults');

// Selection mode elements
const singleShareModeBtn = document.getElementById('singleShareModeBtn');
const multiShareModeBtn = document.getElementById('multiShareModeBtn');
const multiSelectActions = document.getElementById('multiSelectActions');
const selectedCount = document.getElementById('selectedCount');
const clearSelectionBtn = document.getElementById('clearSelectionBtn');
const tweetSelectedBtn = document.getElementById('tweetSelectedBtn');

// Modal Elements
const tweetModal = document.getElementById('tweetModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelTweetBtn = document.getElementById('cancelTweetBtn');
const tweetTextarea = document.getElementById('tweetTextarea');
const charCounter = document.getElementById('charCounter');
const charProgress = document.getElementById('charProgress');
const charCount = document.getElementById('charCount');
const formatCleanBtn = document.getElementById('formatCleanBtn');
const formatMarketingBtn = document.getElementById('formatMarketingBtn');
const publishTweetBtn = document.getElementById('publishTweetBtn');

// Toast Notification Element
const toastNotification = document.getElementById('toastNotification');
const toastMessage = document.getElementById('toastMessage');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes(false);
    setupEventListeners();
});

// Setup All Event Listeners
function setupEventListeners() {
    // Refresh button
    refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    retryBtn.addEventListener('click', () => fetchReleaseNotes(true));

    // Search and filter
    searchInput.addEventListener('input', (e) => {
        currentSearchQuery = e.target.value.toLowerCase();
        renderTimeline();
    });

    typeFilters.addEventListener('click', (e) => {
        const badge = e.target.closest('.filter-badge');
        if (!badge) return;

        // Toggle active status
        document.querySelectorAll('.filter-badge').forEach(b => b.classList.remove('active'));
        badge.classList.add('active');

        currentFilterType = badge.dataset.type;
        renderTimeline();
    });

    // Share Mode Change
    document.getElementsByName('shareMode').forEach(radio => {
        radio.addEventListener('change', (e) => {
            setShareMode(e.target.value);
        });
    });

    singleShareModeBtn.addEventListener('click', () => {
        document.querySelector('input[name="shareMode"][value="single"]').checked = true;
        setShareMode('single');
    });

    multiShareModeBtn.addEventListener('click', () => {
        document.querySelector('input[name="shareMode"][value="multi"]').checked = true;
        setShareMode('multi');
    });

    // Multi-select management
    clearSelectionBtn.addEventListener('click', clearAllSelections);
    tweetSelectedBtn.addEventListener('click', draftMultiTweet);

    // Modal behavior
    closeModalBtn.addEventListener('click', hideModal);
    cancelTweetBtn.addEventListener('click', hideModal);
    tweetTextarea.addEventListener('input', updateCharCount);

    // Formatter helpers
    formatCleanBtn.addEventListener('click', applyCleanFormat);
    formatMarketingBtn.addEventListener('click', applyMarketingFormat);

    // Publish action
    publishTweetBtn.addEventListener('click', publishTweet);

    // Close modal on click outside
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) hideModal();
    });
}

// Fetch Notes from API
async function fetchReleaseNotes(forceRefresh = false) {
    showLoader();
    setSyncingState(true);
    
    try {
        const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const res = await response.json();
        
        if (res.status === 'success') {
            allNotes = res.data;
            processUpdates();
            renderTimeline();
            updateSyncStatus(res.source);
            showToast(forceRefresh ? 'Synced fresh release notes!' : 'Loaded release notes.');
        } else {
            throw new Error(res.message || 'Unknown backend error');
        }
    } catch (err) {
        console.error('Error fetching release notes:', err);
        showError(err.message);
    } finally {
        setSyncingState(false);
    }
}

// UI State Updates for Syncing
function setSyncingState(isSyncing) {
    if (isSyncing) {
        refreshSpinner.style.display = 'block';
        refreshBtn.disabled = true;
        
        const dot = syncStatus.querySelector('.status-dot');
        const text = syncStatus.querySelector('.status-text');
        dot.className = 'status-dot loading';
        text.textContent = 'Syncing notes...';
    } else {
        refreshSpinner.style.display = 'none';
        refreshBtn.disabled = false;
    }
}

// Set status bar information
function updateSyncStatus(source) {
    const dot = syncStatus.querySelector('.status-dot');
    const text = syncStatus.querySelector('.status-text');
    dot.className = 'status-dot';
    
    let sourceStr = 'Cached';
    if (source === 'fresh') {
        sourceStr = 'Live';
    } else if (source === 'offline_cache') {
        sourceStr = 'Offline Cache';
        dot.className = 'status-dot error';
    }
    
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    text.textContent = `Synced (${sourceStr}) at ${timeStr}`;
}

// Process entries into individual updates
function processUpdates() {
    parsedUpdates = [];
    allNotes.forEach(entry => {
        const updates = parseEntryContent(entry);
        parsedUpdates.push(...updates);
    });
}

// HTML to Multi-update Parsing (Helper)
function parseEntryContent(entry) {
    const doc = new DOMParser().parseFromString(entry.content, 'text/html');
    const children = Array.from(doc.body.children);
    
    // Check if entry has standard release subheadings
    const hasHeadings = children.some(el => ['H2', 'H3', 'H4'].includes(el.tagName));
    
    if (!hasHeadings) {
        return [{
            id: `${entry.id}-0`,
            date: entry.title,
            updated: entry.updated,
            link: entry.link,
            type: 'Update',
            html: entry.content,
            text: stripHtml(entry.content).trim()
        }];
    }
    
    const blocks = [];
    let currentBlock = null;
    let index = 0;
    
    children.forEach(child => {
        if (['H2', 'H3', 'H4'].includes(child.tagName)) {
            if (currentBlock) {
                blocks.push(currentBlock);
            }
            currentBlock = {
                id: `${entry.id}-${index++}`,
                date: entry.title,
                updated: entry.updated,
                link: entry.link,
                type: child.textContent.trim(),
                html: '',
                textElements: []
            };
        } else {
            if (!currentBlock) {
                currentBlock = {
                    id: `${entry.id}-${index++}`,
                    date: entry.title,
                    updated: entry.updated,
                    link: entry.link,
                    type: 'Update',
                    html: '',
                    textElements: []
                };
            }
            currentBlock.html += child.outerHTML;
            currentBlock.textElements.push(child.textContent);
        }
    });
    
    if (currentBlock) {
        blocks.push(currentBlock);
    }
    
    return blocks.map(block => ({
        ...block,
        text: block.textElements.join('\n').trim()
    }));
}

// Map descriptive title string to standard category classes
function mapType(typeStr) {
    const s = typeStr.toLowerCase();
    if (s.includes('feature')) return 'feature';
    if (s.includes('fix') || s.includes('bug')) return 'fix';
    if (s.includes('deprecat')) return 'deprecated';
    if (s.includes('change')) return 'change';
    return 'update';
}

// Clean HTML tags and return plain text
function stripHtml(htmlString) {
    const doc = new DOMParser().parseFromString(htmlString, 'text/html');
    return doc.body.textContent || "";
}

// UI Share Mode Transition
function setShareMode(mode) {
    currentShareMode = mode;
    
    if (mode === 'multi') {
        multiSelectActions.style.display = 'flex';
        // Add visual cues to cards
        document.querySelectorAll('.note-card').forEach(card => {
            card.classList.add('selectable');
        });
    } else {
        multiSelectActions.style.display = 'none';
        clearAllSelections();
        // Remove visual cues from cards
        document.querySelectorAll('.note-card').forEach(card => {
            card.classList.remove('selectable', 'selected');
        });
    }
}

// Render Timeline Feed
function renderTimeline() {
    // Filter updates
    const filtered = parsedUpdates.filter(update => {
        const matchesType = (currentFilterType === 'all') || (mapType(update.type) === currentFilterType);
        const matchesQuery = !currentSearchQuery || 
                             update.text.toLowerCase().includes(currentSearchQuery) ||
                             update.type.toLowerCase().includes(currentSearchQuery) ||
                             update.date.toLowerCase().includes(currentSearchQuery);
        return matchesType && matchesQuery;
    });

    if (filtered.length === 0) {
        feedTimeline.style.display = 'none';
        noResults.style.display = 'block';
        hideLoader();
        return;
    }

    noResults.style.display = 'none';
    feedTimeline.innerHTML = '';
    
    // Group filtered updates by date
    const groups = {};
    filtered.forEach(update => {
        if (!groups[update.date]) {
            groups[update.date] = [];
        }
        groups[update.date].push(update);
    });

    // Populate Groups
    Object.keys(groups).forEach(date => {
        const groupContainer = document.createElement('div');
        groupContainer.className = 'timeline-group';
        
        groupContainer.innerHTML = `
            <div class="timeline-date-header">
                <div class="timeline-node"></div>
                <div class="timeline-date-text">${date}</div>
            </div>
            <div class="timeline-cards"></div>
        `;
        
        const cardsContainer = groupContainer.querySelector('.timeline-cards');
        
        groups[date].forEach(update => {
            const card = createCardElement(update);
            cardsContainer.appendChild(card);
        });
        
        feedTimeline.appendChild(groupContainer);
    });

    feedTimeline.style.display = 'flex';
    hideLoader();
}

// Card DOM Creator
function createCardElement(update) {
    const typeClass = mapType(update.type);
    const card = document.createElement('article');
    
    card.className = `note-card ${currentShareMode === 'multi' ? 'selectable' : ''} ${selectedUpdates.has(update.id) ? 'selected' : ''}`;
    card.dataset.id = update.id;

    // Checkbox column template
    const checkboxHtml = `
        <div class="card-checkbox-col" style="${currentShareMode === 'multi' ? '' : 'display: none;'}">
            <div class="custom-checkbox">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4">
                    <polyline points="20 6 9 17 4 12"/>
                </svg>
            </div>
        </div>
    `;

    card.innerHTML = `
        ${checkboxHtml}
        <div class="card-body-col">
            <div class="card-meta">
                <span class="type-badge ${typeClass}">${update.type}</span>
                <a href="${update.link}" target="_blank" rel="noopener noreferrer" class="card-permalink" title="View official release notes">
                    <span>${update.date}</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>
                    </svg>
                </a>
            </div>
            <div class="card-html-content">${update.html}</div>
        </div>
        <div class="card-actions-col" style="${currentShareMode === 'single' ? '' : 'display: none;'}">
            <button class="btn-tweet-action" title="Tweet this update">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
            </button>
        </div>
    `;

    // Event listeners
    if (currentShareMode === 'multi') {
        card.addEventListener('click', () => toggleCardSelection(update.id, card));
    } else {
        const tweetBtn = card.querySelector('.btn-tweet-action');
        tweetBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            draftSingleTweet(update);
        });
    }

    return card;
}

// Toggle multi-select card checkbox
function toggleCardSelection(id, cardElement) {
    if (selectedUpdates.has(id)) {
        selectedUpdates.delete(id);
        cardElement.classList.remove('selected');
    } else {
        selectedUpdates.add(id);
        cardElement.classList.add('selected');
    }
    
    updateMultiSelectUI();
}

// Clear multi-select state
function clearAllSelections() {
    selectedUpdates.clear();
    document.querySelectorAll('.note-card').forEach(card => {
        card.classList.remove('selected');
    });
    updateMultiSelectUI();
}

// Refresh count of items and disabled state on sidebar actions
function updateMultiSelectUI() {
    const count = selectedUpdates.size;
    selectedCount.textContent = count;
    tweetSelectedBtn.disabled = (count === 0);
}

// Draft a single update tweet
let lastActiveUpdate = null; // Stash reference to single active update object
function draftSingleTweet(update) {
    lastActiveUpdate = update;
    const cleanText = formatTextForTweet(update.text);
    
    // Default single tweet structure
    const defaultTweet = `BigQuery Update: ${update.type} (${update.date}) 🚀\n\n${cleanText}\n\nRead details: ${update.link}\n#BigQuery #GoogleCloud`;
    
    showModal(defaultTweet);
}

// Draft a digest tweet from multiple selections
function draftMultiTweet() {
    if (selectedUpdates.size === 0) return;
    
    // Sort selected updates by date
    const selectedList = parsedUpdates.filter(u => selectedUpdates.has(u.id));
    
    let digestText = `BigQuery Release Pulse 📊\n\n`;
    
    selectedList.forEach(u => {
        const emoji = getEmojiForType(u.type);
        // Truncate descriptions to fit within Tweet size easily
        const cleanBody = formatTextForTweet(u.text);
        const excerpt = cleanBody.length > 80 ? cleanBody.substring(0, 77) + '...' : cleanBody;
        
        digestText += `${emoji} ${u.type}: ${excerpt}\n\n`;
    });
    
    digestText += `Docs: https://docs.cloud.google.com/bigquery/docs/release-notes\n#BigQuery`;
    
    showModal(digestText);
}

// Map types to emojis for tweets
function getEmojiForType(typeStr) {
    const t = mapType(typeStr);
    switch (t) {
        case 'feature': return '🚀';
        case 'fix': return '🛠️';
        case 'deprecated': return '⚠️';
        case 'change': return '🔄';
        default: return '📢';
    }
}

// Clean Markdown/HTML code references and extra spaces
function formatTextForTweet(text) {
    return text
        .replace(/`([^`]+)`/g, '"$1"') // Replace backticks with quotes
        .replace(/\n\s*\n/g, '\n')     // Collapse double line breaks
        .replace(/\s+/g, ' ')          // Collapse double spaces
        .trim();
}

// Preset formatting: Standard clean text style
function applyCleanFormat() {
    let rawText = tweetTextarea.value;
    // Strip hashtags or prefix formatting and clean extra spaces
    rawText = rawText
        .replace(/[🚀🛠️⚠️🔄📢✨📊]/g, '') // remove emojis
        .replace(/\n+/g, '\n\n')         // normalize spaces
        .trim();
        
    tweetTextarea.value = rawText;
    updateCharCount();
}

// Preset formatting: High engagement social style
function applyMarketingFormat() {
    let text = tweetTextarea.value;
    
    // If emojis already exist, don't double add
    if (/[🚀🛠️⚠️🔄✨📊]/.test(text)) return;
    
    // Prepend sparkle
    text = `✨ BigQuery Release Alert! ✨\n\n` + text;
    tweetTextarea.value = text;
    updateCharCount();
}

// Modal Toggle Mechanics
function showModal(initialText) {
    tweetTextarea.value = initialText;
    tweetModal.style.display = 'flex';
    document.body.style.overflow = 'hidden'; // Lock background scrolling
    updateCharCount();
}

function hideModal() {
    tweetModal.style.display = 'none';
    document.body.style.overflow = ''; // Unlock scroll
}

// Text Count Circular Widget Handler
function updateCharCount() {
    const text = tweetTextarea.value;
    const len = text.length;
    charCount.textContent = len;
    
    // SVG radial calculation
    const radius = 16;
    const circumference = 2 * Math.PI * radius; // ~100.5
    
    const percentage = Math.min((len / 280) * 100, 100);
    const offset = circumference - (percentage / 100) * circumference;
    
    charProgress.style.strokeDasharray = `${circumference} ${circumference}`;
    charProgress.style.strokeDashoffset = offset;
    
    if (len > 280) {
        charCounter.className = 'char-count-pill error';
        charProgress.style.stroke = 'var(--danger)';
    } else if (len > 250) {
        charCounter.className = 'char-count-pill warning';
        charProgress.style.stroke = 'var(--warning)';
    } else {
        charCounter.className = 'char-count-pill';
        charProgress.style.stroke = 'var(--primary)';
    }
}

// Redirect to Twitter/X Web Intent Composer
function publishTweet() {
    const text = tweetTextarea.value;
    const encodedText = encodeURIComponent(text);
    const xUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    
    window.open(xUrl, '_blank', 'noopener,noreferrer');
    hideModal();
    showToast('Tweet composer opened in new tab!');
}

// Toast Alert System
let toastTimeout;
function showToast(message) {
    clearTimeout(toastTimeout);
    toastMessage.textContent = message;
    toastNotification.style.display = 'block';
    
    toastTimeout = setTimeout(() => {
        toastNotification.style.display = 'none';
    }, 3000);
}

// Loader and Alert Toggle Controllers
function showLoader() {
    loader.style.display = 'flex';
    feedTimeline.style.display = 'none';
    errorAlert.style.display = 'none';
}

function hideLoader() {
    loader.style.display = 'none';
}

function showError(message) {
    loader.style.display = 'none';
    feedTimeline.style.display = 'none';
    noResults.style.display = 'none';
    errorText.textContent = message || 'An unexpected connection error occurred.';
    errorAlert.style.display = 'flex';
}
