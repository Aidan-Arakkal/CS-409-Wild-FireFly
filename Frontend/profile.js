// Data now comes from the backend (SightingsAPI in api.js, Gabe's /api/sightings).
// The page is rendered from the sightings array into the same markup the static mock used,
// then the original filter / group / map / detail logic runs on it unchanged.

// Fallback shown if the server can't be reached (e.g. Render free tier waking up).
const MOCK_SIGHTINGS = [
    { _id: 'mock-1', species: 'Giraffe', seenAt: '2026-11-09', image: './images/africa-safari-giraffes.jpg.webp',
      location: { name: 'Masai Mara National Reserve, Kenya', lat: -1.49, lng: 35.14 },
      notes: 'Tall browsing mammal with a patterned coat, feeding on leaves high in trees.' },
    { _id: 'mock-2', species: 'Cheetah', seenAt: '2026-11-06', image: './images/african-safari-cheetah-trcuk.jpg.webp',
      location: { name: 'Masai Mara National Reserve, Kenya', lat: -1.49, lng: 35.14 },
      notes: 'Slender, spotted predator adapted for fast chases across open grassland.' },
    { _id: 'mock-3', species: 'Rhinoceros', seenAt: '2026-10-18', image: './images/africa-safari-rhinos.jpg.webp',
      location: { name: 'Kruger National Park, South Africa', lat: -24.0, lng: 31.5 },
      notes: 'Large horned herbivore with thick skin and strong senses of smell and hearing.' },
    { _id: 'mock-4', species: 'Zebra', seenAt: '2026-10-12', image: './images/ngorongoro_conservation-zebras.jpg.webp',
      location: { name: 'Serengeti National Park, Tanzania', lat: -2.33, lng: 34.83 },
      notes: 'Striped grazing animal that lives in herds; each individual has a distinctive stripe pattern.' },
    { _id: 'mock-5', species: 'Nile Crocodile', seenAt: '2026-10-04', image: './images/crocodile-945308_1280.jpg.webp',
      location: { name: 'Kruger National Park, South Africa', lat: -24.0, lng: 31.5 },
      notes: 'Aquatic ambush predator often seen resting on riverbanks or waiting near the water.' },
    { _id: 'mock-6', species: 'Gazelle', seenAt: '2026-09-25', image: './images/gazelle_safari_antelope__-1060x706.jpg.webp',
      location: { name: 'Serengeti National Park, Tanzania', lat: -2.33, lng: 34.83 },
      notes: 'Swift, slender antelope that grazes in open country and escapes predators through agility.' }
];

let sightings = [];
let usingMock = false;
let currentUser = null;

// Convert a sighting from the backend's format to the shape this page draws.
// Backend: { _id, species, description, dateCreated, image,
//            location: { coordinates: [lng, lat], placeName } }
function fromApi(s) {
    const [lng, lat] = s.location?.coordinates || [];
    return {
        _id: s._id,
        species: s.species,
        notes: s.description,
        speciesDescription: s.speciesDescription,
        seenAt: s.dateCreated,
        image: s.image,
        location: { name: s.location?.placeName || undefined, lat, lng }
    };
}

// These were consts captured once at load; now re-queried after each render.
let cards = [];
let groupHeadings = [];
let mapPoints = [];
const memoryGrid = document.getElementById('memory-grid');
const searchInput = document.getElementById('search');
const groupSelect = document.getElementById('group');
const mapSelect = document.getElementById('map-place');
const detailDialog = document.getElementById('detail');
const addDialog = document.getElementById('add-dialog');
const addForm = document.getElementById('add-form');
const addStatus = document.getElementById('add-status');
let selectedCard = null;

// ---------- Rendering from data ----------

function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
        if (key === 'dataset') Object.assign(node.dataset, value);
        else if (key in node) node[key] = value;
        else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
}

const locationName = (s) => s.location?.name || 'Unknown location';
const dateString = (s) => new Date(s.seenAt).toISOString().slice(0, 10);
const unique = (values) => [...new Set(values)];

function renderCard(s) {
    const art = el('span', { className: 'art' });
    if (s.image) {
        const img = el('img', { src: s.image, alt: s.species, loading: 'lazy' });
        img.addEventListener('error', () => { art.textContent = '🌿'; }); // broken/missing image link
        art.append(img);
    } else {
        art.textContent = '🌿';
    }

    const button = el('button', {
        type: 'button',
        className: 'memory-button',
        'aria-label': `Open ${s.species} sighting at ${locationName(s)}`
    },
        art,
        el('span', { className: 'body' },
            el('span', { className: 'tag' }, locationName(s)),
            el('span', { className: 'card-title' }, s.species),
            el('small', {}, dateString(s)),
            el('span', { className: 'card-notes', hidden: true }, s.notes || ''),
            el('strong', {}, 'View Memory →')
        )
    );
    const card = el('article', { className: 'card', id: 'memory-' + s._id, dataset: { id: s._id } }, button);
    button.addEventListener('click', () => openMemory(card));
    return card;
}

function renderHeadings(type, values) {
    return values.map((value) => el('h3', {
        className: 'group-heading', hidden: true, dataset: { groupType: type, groupValue: value }
    }, value));
}

function renderMapControls() {
    const previous = mapSelect.value;
    const places = new Map(); // name -> {lat, lng}
    for (const s of sightings) {
        if (s.location?.lat != null && !places.has(locationName(s))) places.set(locationName(s), s.location);
    }
    mapSelect.replaceChildren(...[...places].map(([name, loc]) =>
        el('option', { value: name, dataset: { latitude: loc.lat, longitude: loc.lng } }, name)));
    if (places.has(previous)) mapSelect.value = previous;

    const pointsContainer = document.getElementById('map-points');
    pointsContainer.replaceChildren(...sightings.map((s) =>
        el('div', { className: 'map-point', dataset: { location: locationName(s) } },
            el('strong', {}, s.species),
            el('span', {}, `${dateString(s)} · ${locationName(s)}`))));
    
    locationDropdown.refresh();
}

function render() {
    memoryGrid.replaceChildren(
        ...renderHeadings('location', unique(sightings.map(locationName))),
        ...renderHeadings('species', unique(sightings.map((s) => s.species))),
        ...sightings.map(renderCard)
    );
    renderMapControls();

    cards = Array.from(document.querySelectorAll('#memory-grid .card'));
    groupHeadings = Array.from(document.querySelectorAll('.group-heading'));
    mapPoints = document.querySelectorAll('.map-point');

    updateTotals();
    updateSightings();
    updateMap();
}

async function loadSightings() {
    try {
        currentUser = await getCurrentUser();
        if (!currentUser) {
            window.location.assign('./index.html'); // not signed in
            return;
        }
        sightings = (await SightingsAPI.list(currentUser.id)).map(fromApi);
        usingMock = false;
    } catch (error) {
        sightings = MOCK_SIGHTINGS;
        usingMock = true;
    }
    render();
    if (usingMock) {
        document.getElementById('results-count').textContent += ' (demo data — server unavailable)';
    }
}

// ---------- Original page logic (unchanged except where noted) ----------

function getCardValue(card, field) {
    if (field === 'species') {
        return card.querySelector('.card-title').textContent.trim();
    }
    if (field === 'location') {
        return card.querySelector('.tag').textContent.trim();
    }
    if (field === 'date') {
        return card.querySelector('small').textContent.trim();
    }
    return card.querySelector('.card-notes').textContent.trim();
}

function updateSightings() {
    viewDropdown.sync();

    const query = searchInput.value.trim().toLowerCase();
    const view = groupSelect.value;
    const matches = [];

    for (let i = 0; i < groupHeadings.length; i++) {
        groupHeadings[i].hidden = true;
    }

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const text = getCardValue(card, 'species') + ' ' +
            getCardValue(card, 'location') + ' ' + getCardValue(card, 'notes');
        const isMatch = text.toLowerCase().includes(query);
        card.hidden = !isMatch;
        if (isMatch) {
            matches.push(card);
        }
    }

    let title = 'All Sightings';
    if (view === 'newest') {
        title = 'Newest Sightings';
        matches.sort(function (first, second) {
            const firstDate = getCardValue(first, 'date');
            const secondDate = getCardValue(second, 'date');
            if (firstDate > secondDate) {
                return -1;
            }
            if (firstDate < secondDate) {
                return 1;
            }
            return 0;
        });
    } else if (view === 'location') {
        title = 'Sightings by Location';
    } else if (view === 'species') {
        title = 'Sightings by Species';
    }

    document.getElementById('results-heading').textContent = title;
    document.getElementById('results-count').textContent = matches.length + ' of ' + cards.length + ' sightings shown';
    document.getElementById('empty-state').hidden = matches.length !== 0;

    if (view === 'location' || view === 'species') {
        for (let i = 0; i < groupHeadings.length; i++) {
            const heading = groupHeadings[i];
            if (heading.dataset.groupType !== view) {
                continue;
            }
            let headingAdded = false;
            for (let j = 0; j < matches.length; j++) {
                const card = matches[j];
                if (getCardValue(card, view) === heading.dataset.groupValue) {
                    if (!headingAdded) {
                        heading.hidden = false;
                        memoryGrid.appendChild(heading);
                        headingAdded = true;
                    }
                    memoryGrid.appendChild(card);
                }
            }
        }
    } else {
        for (let i = 0; i < matches.length; i++) {
            memoryGrid.appendChild(matches[i]);
        }
    }
}

function clearSearch() {
    searchInput.value = '';
    updateSightings();
    searchInput.focus();
}

function openMemory(card) {
    selectedCard = card;

    const cardImage = card.querySelector('.art img');
    const detailImage = document.getElementById('detail-image');

    // Changed: sightings without a photo have no <img>.
    detailImage.hidden = !cardImage;
    if (cardImage) {
        detailImage.src = cardImage.getAttribute('src');
        detailImage.alt = cardImage.alt;
    }

    document.getElementById('detailtitle').textContent =
        getCardValue(card, 'species');

    document.getElementById('detail-meta').textContent =
        getCardValue(card, 'location') + ' · ' +
        getCardValue(card, 'date');

    document.getElementById('detail-notes').textContent =
        getCardValue(card, 'notes');

    const sighting = sightings.find((item) => item._id === card.dataset.id);
    const { preview, remaining } = getSpeciesDescriptionParts(
        sighting?.speciesDescription || ''
    );
    const detailDesc = document.getElementById('detail-species-description');
    const more = document.getElementById('detail-species-more');
    const toggle = document.getElementById('toggle-species-description');

    detailDesc.textContent = preview;
    detailDesc.parentElement.hidden = !preview;
    more.textContent = remaining;
    more.hidden = true;
    toggle.hidden = !remaining;
    toggle.textContent = 'Show more';
    toggle.setAttribute('aria-expanded', 'false');

    // Changed: only offer the map if this sighting has coordinates.
    document.getElementById('show-on-map').hidden =
        !Array.from(mapSelect.options).some((o) => o.value === getCardValue(card, 'location'));
    document.getElementById('delete-sighting').hidden = usingMock;

    document.getElementById('edit-sighting').hidden = usingMock;

    detailDialog.showModal();
}

function closeMemory() {
    detailDialog.close();
}

function updateMap() {
    locationDropdown.sync();

    const option = mapSelect.options[mapSelect.selectedIndex];
    // Changed: handle "no sightings with coordinates yet".
    if (!option) {
        document.getElementById('sighting-map').removeAttribute('src');
        document.getElementById('map-summary').textContent = 'No sighting locations yet.';
        return;
    }
    const coordinates = option.dataset.latitude + ',' + option.dataset.longitude;
    document.getElementById('sighting-map').src = 'https://www.google.com/maps?q=' +
        encodeURIComponent(coordinates) + '&z=14&output=embed';

    let count = 0;
    for (let i = 0; i < mapPoints.length; i++) {
        const point = mapPoints[i];
        point.hidden = point.dataset.location !== mapSelect.value;
        if (!point.hidden) {
            count++;
        }
    }
    document.getElementById('map-summary').textContent = mapSelect.value + ' · ' + count + ' sightings';
}

function showMemoryOnMap() {
    if (selectedCard === null) {
        return;
    }
    mapSelect.value = getCardValue(selectedCard, 'location');
    updateMap();
    closeMemory();
    const heading = document.getElementById('map-title');
    heading.tabIndex = -1;
    heading.focus();
    heading.scrollIntoView({ behavior: 'smooth' });
}

function updateTotals() {
    const species = [];
    const locations = [];
    for (let i = 0; i < cards.length; i++) {
        const speciesName = getCardValue(cards[i], 'species');
        const locationName = getCardValue(cards[i], 'location');
        if (speciesName !== 'Unknown species' && species.indexOf(speciesName) === -1) {
            species.push(speciesName);
        }
        if (locations.indexOf(locationName) === -1) {
            locations.push(locationName);
        }
    }
    document.getElementById('total-sightings').textContent = cards.length;
    document.getElementById('total-species').textContent = species.length;
    document.getElementById('total-locations').textContent = locations.length;
}

function openJournal() {
    document.getElementById('journal-title').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openExplore() {
    window.location = 'explore.html';
}

// ---------- Change the species dropdown based on location ------------

// ---------- iNaturalist local species & one-time description fetch ----------

const speciesInput = document.getElementById('sighting-species');
const speciesDescInput = document.getElementById('sighting-species-description');
const speciesDropdown = document.getElementById('species-dropdown');
const speciesOptions = document.getElementById('species-options');
const speciesValue = document.getElementById('species-value');
const speciesSummary = speciesDropdown.querySelector('summary');
const speciesPreview = document.getElementById('species-description-preview');
const manualSpeciesField = document.getElementById('manual-species-field');
const manualSpeciesInput = document.getElementById('manual-species');

document.getElementById('enter-species-manually').addEventListener('click', () => {
    setSpeciesSelection('', '');
    speciesDropdown.open = false;
    manualSpeciesField.hidden = false;
    manualSpeciesInput.required = true;
    manualSpeciesInput.focus();
});

document.getElementById('back-to-species-suggestions')
    .addEventListener('click', (event) => {
        event.stopPropagation();
        manualSpeciesInput.required = false;
        manualSpeciesInput.value = '';
        manualSpeciesField.hidden = true;
        speciesDropdown.open = true;
        speciesSummary.focus();
});

let speciesRequestId = 0;
let pendingDescriptionPromise = null;

function stripHtml(html) {
    if (!html) return '';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').trim();
}

const speciesSentenceSegmenter = new Intl.Segmenter('en', {
    granularity: 'sentence'
});

function getSpeciesDescriptionParts(description) {
    const sentences = [];

    for (const { segment } of speciesSentenceSegmenter.segment(description)) {
        const sentence = segment.trim();

        if (sentence.endsWith('…') || sentence.endsWith('...')) {
            continue;
        }

        if (/[.!?]["'”’)]*$/.test(sentence)) {
            sentences.push(sentence);
        }
    }

    return {
        preview: sentences.slice(0, 2).join(' '),
        remaining: sentences.slice(2).join(' ')
    };
}

function setSpeciesSelection(name, description = '') {
    speciesInput.value = name;
    speciesDescInput.value = description;
    speciesValue.textContent = name || 'Choose a species';

    speciesOptions.querySelectorAll('button').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.value === name));
    });

    const { preview } = getSpeciesDescriptionParts(description);
    speciesPreview.textContent = preview;
    speciesPreview.parentElement.hidden = !preview;
}

async function fetchTaxonSummaryOnce(taxonId) {
    const response = await fetch(`https://api.inaturalist.org/v1/taxa/${taxonId}`);
    if (!response.ok) return '';
    const data = await response.json();
    return stripHtml(data.results?.[0]?.wikipedia_summary);
}

function renderSpeciesOptions(results) {
    speciesOptions.textContent = '';

    if (!results.length) {
        speciesValue.textContent = speciesInput.value || 'No local species found';
        return;
    }

    for (const item of results) {
        const taxon = item.taxon;
        if (!taxon) continue;

        const commonName = taxon.preferred_common_name || taxon.name;
        const photoUrl = taxon.default_photo?.square_url || '';
        const inlineSummary = stripHtml(taxon.wikipedia_summary);

        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.value = commonName;
        button.setAttribute('aria-pressed', String(speciesInput.value === commonName));

        if (photoUrl) {
            button.append(el('img', {
                className: 'species-thumb',
                src: photoUrl,
                alt: '',
                loading: 'lazy'
            }));
        }

        button.append(el('span', { className: 'species-name' },
            el('span', {}, commonName),
            taxon.preferred_common_name ? el('small', {}, taxon.name) : ''
        ));

        button.addEventListener('click', () => {
            speciesDropdown.open = false;
            setSpeciesSelection(commonName, inlineSummary);
            manualSpeciesInput.required = false;
            manualSpeciesInput.value = '';
            manualSpeciesField.hidden = true;
            speciesSummary.focus();

            // Fetch once only if species_counts didn't already include wikipedia_summary
            if (!inlineSummary) {
                speciesPreview.textContent = 'Loading species description…';
                speciesPreview.parentElement.hidden = false;

                pendingDescriptionPromise = fetchTaxonSummaryOnce(taxon.id)
                    .then((summary) => {
                        if (manualSpeciesField.hidden && speciesInput.value === commonName) {
                            setSpeciesSelection(commonName, summary);
                        }
                    })
                    .catch(() => {
                        if (manualSpeciesField.hidden && speciesInput.value === commonName) {
                            speciesPreview.parentElement.hidden = true;
                        }
                    })
                    .finally(() => {
                        pendingDescriptionPromise = null;
                    });
            }
        });

        speciesOptions.append(button);
    }

    if (!speciesInput.value) {
        speciesValue.textContent = 'Choose a species';
    }
}

async function fetchLocalSpeciesByCoords(lat, lng) {
    const currentId = ++speciesRequestId;
    if (!speciesInput.value) {
        speciesValue.textContent = 'Loading local species…';
    }

    try {
        const url = `https://api.inaturalist.org/v1/observations/species_counts` +
            `?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}` +
            `&radius=25&per_page=30&locale=en`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Could not load local species.');

        const data = await response.json();
        if (currentId !== speciesRequestId) return;
        renderSpeciesOptions(data.results || []);
    } catch {
        if (currentId !== speciesRequestId) return;
        speciesOptions.textContent = '';
        if (!speciesInput.value) {
            speciesValue.textContent = 'Could not load local species';
        }
    }
}

function loadLocalSpeciesForForm() {
    const lat = addForm.elements.lat;
    const lng = addForm.elements.lng;

    speciesRequestId++;
    speciesOptions.textContent = '';

    if (!lat.value || !lng.value || !lat.validity.valid || !lng.validity.valid) {
        speciesValue.textContent =
            speciesInput.value || 'Enter coordinates to load species';
        return;
    }

    fetchLocalSpeciesByCoords(lat.valueAsNumber, lng.valueAsNumber);
}

speciesDropdown.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        event.preventDefault();
        speciesDropdown.open = false;
        speciesSummary.focus();
    }
});

document.addEventListener('click', (event) => {
    if (!speciesDropdown.contains(event.target)) {
        speciesDropdown.open = false;
    }
});

let coordDebounceTimer = null;
function scheduleSpeciesReload() {
    speciesRequestId++;
    speciesOptions.textContent = '';
    clearTimeout(coordDebounceTimer);
    coordDebounceTimer = setTimeout(loadLocalSpeciesForForm, 400);
}
addForm.elements.lat.addEventListener('input', scheduleSpeciesReload);
addForm.elements.lng.addEventListener('input', scheduleSpeciesReload);

// ---------- New: add / delete through the API ----------

let editingSightingId = null;

let journalMessageTimer;

function showJournalMessage(message, duration = 0) {
    const messageElement = document.getElementById('journal-message');

    clearTimeout(journalMessageTimer);
    messageElement.textContent = message;
    messageElement.hidden = false;

    if (duration > 0) {
        journalMessageTimer = setTimeout(() => {
            messageElement.hidden = true;
            messageElement.textContent = '';
        }, duration);
    }
}

function openAdd() {
    if (usingMock) {
        showJournalMessage(
            'The server is unavailable, so new sightings cannot be saved right now.',
            5000
        );
        return;
    }

    editingSightingId = null;
    addForm.reset();
    manualSpeciesInput.required = false;
    manualSpeciesField.hidden = true;
    speciesDropdown.open = false;
    setSpeciesSelection('', '');
    loadLocalSpeciesForForm();

    document.getElementById('add-title').textContent = 'Add a sighting';
    addForm.querySelector('[type="submit"]').textContent = 'Save sighting';

    addStatus.textContent = '';
    addDialog.showModal();
}

function openEdit() {
    if (usingMock || !selectedCard) {
        return;
    }

    const sighting = sightings.find(function (item) {
        return item._id === selectedCard.dataset.id;
    });

    if (!sighting) {
        return;
    }

    editingSightingId = sighting._id;
    addForm.reset();
    manualSpeciesInput.required = false;
    manualSpeciesField.hidden = true;
    speciesDropdown.open = false;

    setSpeciesSelection(sighting.species || '', sighting.speciesDescription || '');
    addForm.elements.locationName.value = sighting.location.name || '';
    addForm.elements.lat.value = sighting.location.lat ?? '';
    addForm.elements.lng.value = sighting.location.lng ?? '';
    addForm.elements.notes.value = sighting.notes || '';

    loadLocalSpeciesForForm();

    document.getElementById('add-title').textContent = 'Edit sighting';
    addForm.querySelector('[type="submit"]').textContent = 'Save changes';

    addStatus.textContent =
        'Leave the photo empty to keep your current image.';

    closeMemory();
    addDialog.showModal();
}

let addStatusTimer;

function showAddStatus(message, duration = 5000) {
    clearTimeout(addStatusTimer);
    addStatus.textContent = message;

    if (duration > 0) {
        addStatusTimer = setTimeout(() => {
            addStatus.textContent = '';
        }, duration);
    }
}

function updateMissingFields() {
    const missing = [];
    const speciesName = manualSpeciesField.hidden
        ? speciesInput.value
        : manualSpeciesInput.value;

    if (!speciesName.trim()) {
        missing.push('Species');
    }
    if (addForm.elements.lat.validity.valueMissing) {
        missing.push('Latitude');
    }
    if (addForm.elements.lng.validity.valueMissing) {
        missing.push('Longitude');
    }

    if (missing.length === 0) {
        showAddStatus('', 0);
        return true;
    }

    showAddStatus(`Please fill in: ${missing.join(', ')}.`);
    return false;
}

addDialog.addEventListener('close', () => {
    showAddStatus('', 0);
});

addForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    if (!updateMissingFields()) {
        addStatus.scrollIntoView({ block: 'nearest' });
        return;
    }

    const invalidField = Array.from(addForm.elements).find((field) => {
        return field.willValidate && !field.validity.valid;
    });

    if (invalidField) {
        showAddStatus(invalidField.validationMessage);
        invalidField.focus();
        return;
    }

    if (!manualSpeciesField.hidden) {
        setSpeciesSelection(manualSpeciesInput.value.trim(), '');
    }

    const submit = addForm.querySelector('[type="submit"]');
    const cancel = document.getElementById('cancel-add');
    const sightingId = editingSightingId;

    submit.disabled = true;
    cancel.disabled = true;
    showAddStatus('Saving…', 0);

    try {
        if (manualSpeciesField.hidden && pendingDescriptionPromise) {
            await pendingDescriptionPromise;
        }

        const fields = new FormData(addForm);
        const photo = fields.get('photo');

        const sightingData = {
            userId: currentUser.id,
            species: fields.get('species'),
            speciesDescription: fields.get('speciesDescription'),
            description: fields.get('notes'),
            placeName: fields.get('locationName'),
            latitude: fields.get('lat'),
            longitude: fields.get('lng'),
            imageFile: photo && photo.size ? photo : null
        };

        if (sightingId) {
            const updated = await SightingsAPI.update(
                sightingId,
                sightingData
            );

            sightings = sightings.map(function (sighting) {
                if (sighting._id === sightingId) {
                    return fromApi(updated);
                }

                return sighting;
            });
        } else {
            const created = await SightingsAPI.create(sightingData);
            sightings = [fromApi(created), ...sightings];
        }

        render();
        addDialog.close();
        editingSightingId = null;

        if (sightingId) {
            showJournalMessage('Sighting updated.', 3000);
        } else {
            showJournalMessage('Sighting added.', 3000);
        }
    } catch (error) {
        showAddStatus(error.message);
    } finally {
        submit.disabled = false;
        cancel.disabled = false;
    }
});

addDialog.addEventListener('cancel', function (event) {
    if (addForm.querySelector('[type="submit"]').disabled) {
        event.preventDefault();
    }
});

document.getElementById('use-location').addEventListener('click', () => {
    navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
            addForm.elements.lat.value = coords.latitude.toFixed(5);
            addForm.elements.lng.value = coords.longitude.toFixed(5);
            loadLocalSpeciesForForm();
        },
        () => showAddStatus('Could not get your location. Enter the coordinates manually.')
    );
});

const deleteDialog = document.getElementById('delete-dialog');
const deleteStatus = document.getElementById('delete-status');
const confirmDelete = document.getElementById('confirm-delete');
const cancelDelete = document.getElementById('cancel-delete');

let pendingDeleteId = null;

document.getElementById('delete-sighting').addEventListener('click', function () {
    if (!selectedCard || usingMock) {
        return;
    }

    pendingDeleteId = selectedCard.dataset.id;
    deleteStatus.textContent = '';

    closeMemory();
    deleteDialog.showModal();
});

function cancelDeletion() {
    pendingDeleteId = null;
    deleteDialog.close();

    if (selectedCard) {
        openMemory(selectedCard);
    }
}

cancelDelete.addEventListener('click', cancelDeletion);

confirmDelete.addEventListener('click', async function () {
    if (pendingDeleteId === null) {
        return;
    }

    const sightingId = pendingDeleteId;

    confirmDelete.disabled = true;
    cancelDelete.disabled = true;
    deleteStatus.textContent = 'Deleting…';

    try {
        await SightingsAPI.remove(sightingId);

        sightings = sightings.filter(function (sighting) {
            return sighting._id !== sightingId;
        });

        selectedCard = null;
        pendingDeleteId = null;

        deleteDialog.close();
        render();

        showJournalMessage('Sighting deleted.', 3000);
    } catch (error) {
        const message = error.message;
        deleteStatus.textContent = message;
        setTimeout(() => {
            if (deleteStatus.textContent === message) {
                deleteStatus.textContent = '';
            }
        }, 5000);
    } finally {
        confirmDelete.disabled = false;
        cancelDelete.disabled = false;
    }
});

deleteDialog.addEventListener('cancel', function (event) {
    event.preventDefault();

    if (!confirmDelete.disabled) {
        cancelDeletion();
    }
});

document.querySelectorAll('.open-add').forEach((button) => button.addEventListener('click', openAdd));
document.getElementById('cancel-add').addEventListener('click', () => addDialog.close());

// ---------- Original listeners ----------

searchInput.addEventListener('input', updateSightings);
groupSelect.addEventListener('change', updateSightings);
mapSelect.addEventListener('change', updateMap);
document.getElementById('clear-search').addEventListener('click', clearSearch);
document.getElementById('close-detail').addEventListener('click', closeMemory);
detailDialog.addEventListener('click', (event) => {
    if (event.target !== detailDialog) {
        return;
    }

    const bounds = detailDialog.getBoundingClientRect();
    const clickedOutside =
        event.clientX < bounds.left ||
        event.clientX >= bounds.right ||
        event.clientY < bounds.top ||
        event.clientY >= bounds.bottom;

    if (clickedOutside) {
        closeMemory();
    }
});
document.getElementById('show-on-map').addEventListener('click', showMemoryOnMap);
document.getElementById('journal-button').addEventListener('click', openJournal);
// add a listener for the explore button
document.getElementById('explore-button').addEventListener('click', openExplore);
document.getElementById('edit-sighting').addEventListener('click', openEdit);
document.getElementById('toggle-species-description')
    .addEventListener('click', (event) => {
        const more = document.getElementById('detail-species-more');
        const expanded = more.hidden;

        more.hidden = !expanded;
        event.currentTarget.textContent = expanded ? 'Show less' : 'Show more';
        event.currentTarget.setAttribute('aria-expanded', String(expanded));
    });

function setupDropdown(selectId, dropdownId, optionsId, valueId) {
    const select = document.getElementById(selectId);
    const dropdown = document.getElementById(dropdownId);
    const optionsContainer = document.getElementById(optionsId);
    const valueElement = document.getElementById(valueId);
    const summary = dropdown.querySelector('summary');

    function sync() {
        const selectedOption = select.options[select.selectedIndex];

        if (!selectedOption) {
            valueElement.textContent = 'No locations yet';
            dropdown.open = false;
            return;
        }

        valueElement.textContent = selectedOption.textContent;

        const buttons = optionsContainer.querySelectorAll('button');

        for (let i = 0; i < buttons.length; i++) {
            buttons[i].setAttribute(
                'aria-pressed',
                String(buttons[i].dataset.value === select.value)
            );
        }
    }

    function refresh() {
        optionsContainer.textContent = '';

        for (let i = 0; i < select.options.length; i++) {
            const option = select.options[i];
            const button = document.createElement('button');

            button.type = 'button';
            button.textContent = option.textContent;
            button.dataset.value = option.value;

            button.addEventListener('click', function () {
                select.value = option.value;
                dropdown.open = false;

                select.dispatchEvent(
                    new Event('change', { bubbles: true })
                );

                sync();
                summary.focus();
            });

            optionsContainer.appendChild(button);
        }

        sync();
    }

    dropdown.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            dropdown.open = false;
            summary.focus();
        }
    });

    document.addEventListener('click', function (event) {
        if (!dropdown.contains(event.target)) {
            dropdown.open = false;
        }
    });

    refresh();

    return {
        sync: sync,
        refresh: refresh
    };
}

const viewDropdown = setupDropdown(
    'group',
    'view-dropdown',
    'view-options',
    'view-value'
);

const locationDropdown = setupDropdown(
    'map-place',
    'location-dropdown',
    'location-options',
    'location-value'
);

loadSightings();
