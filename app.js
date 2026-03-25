// app.js

// --- Tab Navigation & UI ---
const navItems = document.querySelectorAll('.nav-item');
const tabContents = document.querySelectorAll('.tab-content');

// Helper for Search
const searchResultsContainer = document.getElementById('searchResultsContainer');
const searchResultsList = document.getElementById('searchResultsList');
const noResultsMsg = document.getElementById('noResultsMsg');

function switchTab(targetId) {
    tabContents.forEach(tab => tab.classList.remove('active'));
    navItems.forEach(item => item.classList.remove('active'));
    document.getElementById(targetId).classList.add('active');
    
    const activeNav = document.querySelector(`.nav-item[data-target="${targetId}"]`);
    if(activeNav) activeNav.classList.add('active');

    if (targetId !== 'searchResultsContainer') {
        document.getElementById('searchInput').value = '';
    }
}

navItems.forEach(item => {
    item.addEventListener('click', () => switchTab(item.getAttribute('data-target')));
});

// --- Search Functionality ---
const searchInput = document.getElementById('searchInput');
const searchableItems = document.querySelectorAll('.searchable-item');

searchInput.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase().trim();
    if (query.length === 0) {
        switchTab('dashboard');
        return;
    }
    tabContents.forEach(tab => tab.classList.remove('active'));
    navItems.forEach(item => item.classList.remove('active'));
    searchResultsContainer.classList.add('active');
    searchResultsContainer.classList.remove('d-none');
    
    searchResultsList.innerHTML = '';
    let matchCount = 0;
    searchableItems.forEach(item => {
        const keywords = item.getAttribute('data-search').toLowerCase();
        if (keywords.includes(query)) {
            const clone = item.cloneNode(true);
            if(clone.classList.contains('t-btn')) clone.style.backgroundColor = 'var(--surface-color)';
            searchResultsList.appendChild(clone);
            matchCount++;
        }
    });
    matchCount === 0 ? noResultsMsg.classList.remove('d-none') : noResultsMsg.classList.add('d-none');
});

// --- Leaflet Map Live Tracking ---
let map;
let marker;
let watchId;
let isTracking = false;
let currentLat = 0;
let currentLng = 0;
let currentAddrTxt = "Acquiring GPS Signal...";

const locationBanner = document.getElementById('locationBanner');
const locationDetailsModal = document.getElementById('locationDetailsModal');
const closeLocBtn = document.getElementById('closeLocBtn');
const copyLocBtn = document.getElementById('copyLocBtn');
const currentAddressElements = document.querySelectorAll('#currentAddress, #modalAddress');
const modalCoords = document.getElementById('modalCoords');
const accuracyBadge = document.getElementById('accuracyBadge');

let destMarkers = [];
const clearDestBtn = document.getElementById('clearDestBtn');

function initMap(lat, lng) {
    if (!map) {
        map = L.map('liveMap').setView([lat, lng], 17);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap'
        }).addTo(map);

        const customIcon = L.divIcon({
            className: 'custom-div-icon',
            html: `<div style='background-color:#da3633;width:18px;height:18px;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(0,0,0,0.8);'></div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12]
        });

        // Set zIndexOffset high so live location is always on top of destinations
        marker = L.marker([lat, lng], {icon: customIcon, zIndexOffset: 1000}).addTo(map);
        
        map.on('click', function(e) {
            addDestinationMarker(e.latlng.lat, e.latlng.lng);
        });
    } else {
        map.setView([lat, lng]);
        marker.setLatLng([lat, lng]);
    }
}

function addDestinationMarker(lat, lng) {
    const destIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div style='background-color:var(--accent);width:24px;height:24px;border-radius:50%;border:2px solid white;box-shadow:0 5px 10px rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center;'><i class="fa-solid fa-flag" style="color:white; font-size:0.7rem;"></i></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 28] // bottom center anchoring
    });

    const dMarker = L.marker([lat, lng], {icon: destIcon}).addTo(map);
    destMarkers.push(dMarker);
    
    if (clearDestBtn) clearDestBtn.classList.remove('d-none');
    showToast("Destination marked on map!");
}

if (clearDestBtn) {
    clearDestBtn.addEventListener('click', () => {
        destMarkers.forEach(m => map.removeLayer(m));
        destMarkers = [];
        clearDestBtn.classList.add('d-none');
        showToast("All destinations cleared.");
    });
}

function startLiveTracking() {
    if (navigator.geolocation && !isTracking) {
        isTracking = true;
        
        watchId = navigator.geolocation.watchPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                const accuracy = position.coords.accuracy;
                
                currentLat = lat;
                currentLng = lng;
                
                modalCoords.textContent = `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
                accuracyBadge.textContent = `Acc. ±${Math.round(accuracy)}m`;

                if(map) {
                    marker.setLatLng([lat, lng]);
                    map.setView([lat, lng]);
                }

                // Reverse Geocode
                if (currentAddrTxt.includes("Acquiring") || currentAddrTxt === "Unknown Location") {
                    try {
                        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`);
                        const data = await res.json();
                        if (data && data.display_name) {
                            currentAddrTxt = data.display_name;
                            currentAddressElements.forEach(el => el.textContent = currentAddrTxt);
                        }
                    } catch (e) {
                         currentAddressElements.forEach(el => el.textContent = "GPS Active (No Street Address)");
                    }
                }
            },
            (error) => {
                currentAddressElements.forEach(el => el.textContent = "Location Services Disabled/Denied");
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    }
}

// Map Modal Toggle
locationBanner.addEventListener('click', (e) => {
    if(e.target.closest('#shareLocationBtn')) return;
    locationDetailsModal.classList.add('show');
    
    // Leaflet needs recalculation when unhidden
    if(map) {
        setTimeout(() => map.invalidateSize(), 150);
    } else if (currentLat !== 0) {
        setTimeout(() => {
            initMap(currentLat, currentLng);
            map.invalidateSize();
        }, 150);
    }
});

closeLocBtn.addEventListener('click', () => locationDetailsModal.classList.remove('show'));

document.getElementById('shareLocationBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    shareLoc();
});
copyLocBtn.addEventListener('click', shareLoc);

function shareLoc() {
    const text = `🚨 EMERGENCY! 🚨\nMy Live Location: ${currentAddrTxt}\nGoogle Maps: https://maps.google.com/?q=${currentLat},${currentLng}`;
    if (navigator.share) {
        navigator.share({ title: 'Emergency Location', text: text }).catch(() => {});
    } else {
        navigator.clipboard.writeText(text).then(() => showToast("Copied exact location info."));
    }
}

window.addEventListener('load', startLiveTracking);


// --- AI Assistant Logic (Revamped) ---
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const chatMessages = document.getElementById('chatMessages');

// Add listeners to Quick Action Chips
document.querySelectorAll('.chip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const query = btn.getAttribute('data-query');
        appendMessage(query, false);
        processAiQuery(query);
    });
});

function appendMessage(text, isAi = false, hasAction = false, callNumber = "", callLabel = "", infoText = "") {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${isAi ? 'ai-message' : 'user-message'}`;
    
    if (isAi) {
        let contentHtml = `<i class="fa-solid fa-user-doctor" style="font-size:1.5rem; color:var(--accent); margin-top:2px;"></i><div style="flex:1;"><p>${text}</p>`;
        
        if (hasAction && callNumber) {
            contentHtml += `<div style="display:flex; align-items:center; gap:10px; margin-top:12px;">`;
            contentHtml += `<a href="tel:${callNumber}" class="e-btn red-btn" style="flex:1; padding: 12px; font-size: 1rem; text-decoration: none; justify-content: center; border-radius: 10px;">
                                <i class="fa-solid fa-phone-volume" style="font-size:1.1rem; color: white; margin-right: 8px; width:auto;"></i>
                                <span style="color: white; font-weight: bold;">Call ${callLabel}</span>
                            </a>`;
            if (infoText) {
                // Info button adds an alert explaining the number
                contentHtml += `<button class="icon-btn info-btn" onclick="alert('${infoText}')" title="Why call this number?"><i class="fa-solid fa-circle-info"></i></button>`;
            }
            contentHtml += `</div>`;
        }
        contentHtml += `</div>`;
        msgDiv.innerHTML = contentHtml;
    } else {
        msgDiv.textContent = text;
    }
    
    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function processAiQuery(query) {
    query = query.toLowerCase();
    
    const typingDiv = document.createElement('div');
    typingDiv.className = 'message ai-message';
    typingDiv.innerHTML = `<i class="fa-solid fa-cloud-arrow-down"></i><div style="color: var(--text-muted); font-style: italic;">Assessing protocol...</div>`;
    chatMessages.appendChild(typingDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    
    setTimeout(() => {
        chatMessages.removeChild(typingDiv);
        
        let r = ""; let num = ""; let lab = ""; let info = ""; let act = true;
        
        if (query.includes('forest') || query.includes('lost') || query.includes('stranded')) {
            r = "**Call National Emergency (112) for search and rescue.**\n1. Conserve battery.\n2. Tap the location icon at the top of the app to share your exact GPS map marker.";
            num = "112"; lab = "Emergency (112)"; info = "112 is the single emergency number in India integrated with Police, Fire, and Ambulance. Best for untracked locations.";
        }
        else if (query.includes('fuel') || query.includes('petrol') || query.includes('stand') || query.includes('breakdown')) {
            r = "**Call Highway Helpline (1073).**\n1. Move vehicle off the main road.\n2. Turn on hazard lights.\n3. Share your live Google Maps URL (from location banner).";
            num = "1073"; lab = "Traffic (1073)"; info = "1073 is specifically for road accidents and highway breakdowns where traffic police can send towing or help.";
        }
        else if (query.includes('fire') || query.includes('gas') || query.includes('cylinder') || query.includes('smoke')) {
            r = "**Call Fire Brigade (101) instantly.**\n1. Evacuate area immediately.\n2. Do NOT use electrical switches.";
            num = "101"; lab = "Fire Brigade (101)"; info = "101 reaches the nearest Fire Station. 1906 is also available for LPG gas leaks.";
        }
        else if (query.includes('accident') || query.includes('crash') || query.includes('hit')) {
             r = "**Call Police (100) or Ambulance (102).**\n1. Ensure personal safety away from traffic.\n2. Do not move critically injured people unless it's a hazard.";
             num = "100"; lab = "Police (100)"; info = "Police coordination is necessary for major vehicle collisions to direct traffic and dispatch ambulances.";
        }
        else if (query.includes('snake') || query.includes('bite') || query.includes('animal') || query.includes('dog')) {
            r = "**Call Ambulance (102) immediately.**\n1. Keep victim calm and bitten area still.\n2. Do not apply tourniquet or suck venom.";
            num = "102"; lab = "Ambulance (102)"; info = "Ambulances have anti-venom or can pre-alert hospitals to prepare toxicology treatments.";
        }
        else if (query.includes('heart') || query.includes('chest') || query.includes('stroke') || query.includes('pain')) {
            r = "This is a Code Red Medical Emergency. **Call Ambulance (102).**\n1. Keep person seated and calm.\n2. Ask if they have prescribed heart meds.";
            num = "102"; lab = "Ambulance (102)"; info = "102 handles critical medical transport. Early defibrillation or transport saves lives in cardiac events.";
        }
        else if (query.includes('injur') || query.includes('bleed') || query.includes('cut') || query.includes('blood')) {
             r = "Severe bleeding requires **Ambulance (102).**\nApply firm, direct pressure to wound with a cloth. Elevate if possible.";
             num = "102"; lab = "Ambulance (102)"; info = "For trauma, 102 provides EMTs on route and ensures rapid transport.";
        }
        else if (query.includes('rob') || query.includes('attack') || query.includes('ninja') || query.includes('thief')) {
             r = "**Call Police (100).**\nLock yourself in a safe area. Do not agitate the attackers. Share live location with contacts.";
             num = "100"; lab = "Police (100)"; info = "100 connects directly to the police control room for rapid dispatch.";
        }
        else {
             r = "I'm not sure of the specific severity. **When in doubt about ANY emergency, always call National Emergency (112).**";
             num = "112"; lab = "Emergency (112)"; info = "112 acts like 911; it routes your call to the correct department (Police, Fire, Medical, Rescue).";
        }
        
        r = r.replace(/\n/g, "<br>");
        r = r.replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--text-color); font-size:1.05rem;">$1</strong>');
        appendMessage(r, true, act, num, lab, info);
    }, 800);
}

sendBtn.addEventListener('click', () => {
    const txt = chatInput.value.trim();
    if (txt) { appendMessage(txt, false); chatInput.value = ''; processAiQuery(txt); }
});
chatInput.addEventListener('keypress', e => { if(e.key === 'Enter') sendBtn.click(); });


// --- Contacts Manager ---
const addContactBtn = document.getElementById('addContactBtn');
const addContactModal = document.getElementById('addContactModal');
const cancelContact = document.getElementById('cancelContact');
const saveContact = document.getElementById('saveContact');
const contactNameInput = document.getElementById('contactName');
const contactPhoneInput = document.getElementById('contactPhone');
const personalList = document.getElementById('personalList');
const emptyState = document.getElementById('emptyState');

let contacts = JSON.parse(localStorage.getItem('emergencyContacts')) || [];

function renderContacts() {
    const currentCards = personalList.querySelectorAll('.c-card');
    currentCards.forEach(card => card.remove());

    if (contacts.length === 0) {
        emptyState.style.display = 'block';
    } else {
        emptyState.style.display = 'none';
        contacts.forEach((contact, index) => {
            const card = document.createElement('div');
            card.className = 'c-card';
            card.innerHTML = `
                <div class="c-info">
                    <div class="c-name">${contact.name}</div>
                    <div class="c-phone">${contact.phone}</div>
                </div>
                <div class="c-actions">
                    <button class="c-del-btn" onclick="deleteContact(${index})"><i class="fa-solid fa-trash"></i></button>
                    <a href="tel:${contact.phone}" class="c-call-btn"><i class="fa-solid fa-phone"></i></a>
                </div>
            `;
            personalList.appendChild(card);
        });
    }
}

addContactBtn.addEventListener('click', () => {
    addContactModal.classList.add('show');
    contactNameInput.value = ''; contactPhoneInput.value = '';
});

cancelContact.addEventListener('click', () => addContactModal.classList.remove('show'));

saveContact.addEventListener('click', () => {
    const name = contactNameInput.value.trim();
    const phone = contactPhoneInput.value.trim();
    if (name && phone) {
        contacts.push({ name, phone });
        localStorage.setItem('emergencyContacts', JSON.stringify(contacts));
        renderContacts();
        addContactModal.classList.remove('show');
        showToast("Contact added!");
    } else {
        showToast("Please enter name and phone.");
    }
});

window.deleteContact = (index) => {
    if(confirm("Delete this contact?")) {
        contacts.splice(index, 1);
        localStorage.setItem('emergencyContacts', JSON.stringify(contacts));
        renderContacts();
        showToast("Contact deleted.");
    }
};

renderContacts();


// --- Toast Notification System ---
const toast = document.getElementById('toastNotification');
let toastTimeout;

function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toast.classList.remove('show'); }, 3000);
}


// --- Panic Double Tap System ---
const panicButton = document.getElementById('panicButton');
if (panicButton) {
    let lastTapTime = 0;
    panicButton.addEventListener('click', (e) => {
        const currentTime = new Date().getTime();
        const tapLength = currentTime - lastTapTime;
        
        if (tapLength < 500 && tapLength > 0) { 
            window.location.href = "tel:112";
            showToast("Initiating SOS Call...");
            e.preventDefault();
        } else {
            showToast("Double tap quickly to activate SOS!");
        }
        lastTapTime = currentTime;
    });
}
