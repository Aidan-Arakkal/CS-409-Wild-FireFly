const lat = document.getElementById('search-lat');
const long = document.getElementById('search-long');
const searchUpdate = document.getElementById('search-update');
const searchError = document.getElementById('search-error');
const resultsOutput = document.getElementById('results-output');
const resultsMessage = document.getElementById('results-message');

function openJournal() {
    window.location = 'profile.html';
}

// required for renderSpeciesResults to work, copied from function "el" in profile.js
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

// adapted from "renderSpeciesOptions" in profile.js
function renderSpeciesResults(results, latitude, longitude) {
    for (const { taxon } of results) {
        const name = taxon.preferred_common_name || taxon.name;
        const photo = taxon.default_photo?.medium_url ||
            taxon.default_photo?.square_url || '';

        const art = el('span', { className: 'art' });

        if (photo) {
            art.append(el('img', { src: photo, alt: '', loading: 'lazy' }));
        } else {
            art.textContent = '🌿';
        }

        const button = el('button', { type: 'button' },
            art,
            el('span', { className: 'body' },
                el('span', { className: 'card-title' }, name),
                el('em', { className: 'muted' }, taxon.name)
            )
        );

        button.addEventListener('click', () => {
            openSpecies(taxon, name, photo, latitude, longitude);
        });

        resultsOutput.append(el('article', { className: 'card' }, button));
    }
}

// adapted from "fetchLocalSpeciesByCoords" in profile.js
let latestSpeciesSearch = 0;

async function loadSpeciesfromCoordinates(latitude, longitude) {
    const searchId = ++latestSpeciesSearch;

    resultsOutput.replaceChildren(resultsMessage);
    resultsMessage.hidden = false;
    resultsMessage.textContent = 'Loading species list…';

    try {
        const url = 'https://api.inaturalist.org/v1/observations/species_counts' +
            '?lat=' + encodeURIComponent(latitude) +
            '&lng=' + encodeURIComponent(longitude) +
            '&radius=25&per_page=30&locale=en';
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error('Could not load local species.');
        }

        const data = await response.json();
        if (searchId !== latestSpeciesSearch) return;

        const results = (data.results || []).filter((item) => item.taxon?.name);

        if (results.length === 0) {
            resultsMessage.textContent = 'No local species found.';
            return;
        }

        renderSpeciesResults(results, latitude, longitude);
        resultsMessage.hidden = true;
    } catch {
        if (searchId !== latestSpeciesSearch) return;
        resultsMessage.textContent = 'Unable to load local species.';
    }
}

function updateExplore() {
    // input validation taken from "loadLocalSpeciesForForm" in profile.js
    if (!lat.value || !long.value || !lat.validity.valid || !long.validity.valid) {
        searchError.style.display = "block";
        return;
    } else {
        searchError.style.display = "none";
        const coordinates = lat.valueAsNumber + ',' + long.valueAsNumber;
        document.getElementById('result-map').src = 'https://www.google.com/maps?q=' +
            encodeURIComponent(coordinates) + '&z=14&output=embed';
        loadSpeciesfromCoordinates(lat.valueAsNumber, long.valueAsNumber);
    }
}

searchUpdate.addEventListener('click', updateExplore);
document.getElementById('journal-button').addEventListener('click', openJournal);

const exploreStatus = document.getElementById('explore-status');
let exploreStatusTimer;

function showExploreStatus(message, duration = 5000) {
    clearTimeout(exploreStatusTimer);
    exploreStatus.textContent = message;
    exploreStatus.hidden = !message;

    if (message) {
        exploreStatus.scrollIntoView({ block: 'nearest' });

        exploreStatusTimer = setTimeout(() => {
            exploreStatus.hidden = true;
            exploreStatus.textContent = '';
        }, duration);
    }
}

document.getElementById('use-location').addEventListener('click', () => {
    function showLocationError() {
        showExploreStatus('Could not get your location. Enter the coordinates manually.');
    }

    if (!navigator.geolocation) {
        showLocationError();
        return;
    }

    navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
            lat.value = coords.latitude.toFixed(5);
            long.value = coords.longitude.toFixed(5);
        },
        showLocationError,
        { timeout: 10000 }
    );
});

const speciesDialog = document.getElementById('explore-detail');
const speciesPhoto = document.getElementById('explore-photo');
const speciesDescription = document.getElementById('explore-description');
const saveButton = document.getElementById('explore-save');
const saveStatus = document.getElementById('explore-save-status');

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

let selectedSpecies;
let saving = false;
let saveStatusTimer;

function readSpeciesSummary(html) {
    const doc = new DOMParser().parseFromString(html || '', 'text/html');
    return doc.body.textContent.trim();
}

function shortSpeciesSummary(description) {
    return Array.from(sentenceSegmenter.segment(description), ({ segment }) => segment.trim())
        .filter((sentence) => !/(?:…|\.\.\.)["'”’)]*$/.test(sentence) &&
            /[.!?]["'”’)]*$/.test(sentence))
        .slice(0, 2)
        .join(' ');
}

async function loadSpeciesSummary(taxon) {
    const summary = readSpeciesSummary(taxon.wikipedia_summary);
    if (summary || !Number.isInteger(taxon.id)) return summary;

    try {
        const response = await fetch(
            'https://api.inaturalist.org/v1/taxa/' + taxon.id,
            { signal: AbortSignal.timeout(5000) }
        );

        if (!response.ok) return '';

        const data = await response.json();
        return readSpeciesSummary(data.results?.[0]?.wikipedia_summary);
    } catch {
        return '';
    }
}

function showSaveStatus(message, duration = 5000) {
    clearTimeout(saveStatusTimer);
    saveStatus.textContent = message;

    if (duration > 0) {
        saveStatusTimer = setTimeout(() => {
            saveStatus.textContent = '';
        }, duration);
    }
}

function openSpecies(taxon, name, photo, latitude, longitude) {
    const selection = {
        name,
        latitude,
        longitude,
        saved: false,
        summary: loadSpeciesSummary(taxon)
    };

    selectedSpecies = selection;
    showSaveStatus('', 0);
    saveButton.disabled = saving;

    document.getElementById('explore-species-title').textContent = name;
    document.getElementById('explore-scientific-name').textContent = taxon.name;

    speciesPhoto.hidden = !photo;
    if (photo) {
        speciesPhoto.src = photo;
    } else {
        speciesPhoto.removeAttribute('src');
    }

    speciesDescription.textContent = 'Loading species description…';
    speciesDialog.showModal();

    selection.summary.then((description) => {
        if (selectedSpecies === selection && speciesDialog.open) {
            speciesDescription.textContent = shortSpeciesSummary(description) ||
                'No short description available.';
        }
    });
}

document.getElementById('explore-close').addEventListener('click', () => {
    speciesDialog.close();
});

speciesDialog.addEventListener('click', (event) => {
    if (event.target !== speciesDialog) return;

    const bounds = speciesDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX >= bounds.right ||
        event.clientY < bounds.top || event.clientY >= bounds.bottom) {
        speciesDialog.close();
    }
});

saveButton.addEventListener('click', async () => {
    const selection = selectedSpecies;
    if (!selection || saving || selection.saved) return;

    saving = true;
    saveButton.disabled = true;
    showSaveStatus('Saving…', 0);

    try {
        const user = await getCurrentUser();

        if (!user?.id) {
            if (selectedSpecies === selection && speciesDialog.open) {
                showSaveStatus('Sign in from Account to save a sighting.');
            }
            return;
        }

        await SightingsAPI.create({
            userId: user.id,
            species: selection.name,
            latitude: selection.latitude,
            longitude: selection.longitude,
            speciesDescription: await selection.summary
        });

        selection.saved = true;

        if (selectedSpecies === selection && speciesDialog.open) {
            speciesDialog.close();
        }

        showExploreStatus('Sighting saved successfully.', 3000);
    } catch {
        if (selectedSpecies === selection && speciesDialog.open) {
            showSaveStatus('Could not save the sighting. Please try again.');
        }
    } finally {
        saving = false;
        saveButton.disabled = Boolean(selectedSpecies?.saved);
    }
});