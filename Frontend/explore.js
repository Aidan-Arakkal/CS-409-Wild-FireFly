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
function renderSpeciesResults(results) {
    if (!results.length) {
        resultsMessage.textContent = 'No local species found.';
        return;
    }

    for (const item of results) {
        const taxon = item.taxon;
        if (!taxon) continue;

        const commonName = taxon.preferred_common_name || taxon.name;
        const photoUrl = taxon.default_photo?.square_url || '';
        
        // need to return a div instead of a button
        const resultItem = document.createElement('div');
        resultItem.dataset.value = commonName;

        if (photoUrl) {
            resultItem.append(el('img', {
                className: 'species-thumb',
                src: photoUrl,
                alt: '',
                loading: 'lazy'
            }));
        }

        resultItem.append(el('span', { className: 'species-name' },
            el('span', {}, commonName),
            taxon.preferred_common_name ? el('small', {}, taxon.name) : ''
        ));

        resultsOutput.append(resultItem);
    }
}

// adapted from "fetchLocalSpeciesByCoords" in profile.js
async function loadSpeciesfromCoordinates(lat, long) {
    resultsMessage.hidden = false;
    resultsMessage.textContent = 'Loading species list';
    try {
        // clear results before appending new ones
        while (resultsOutput.firstChild) {
            resultsOutput.removeChild(resultsOutput.firstChild);
        }
        // add back the loading message
        resultsOutput.appendChild(resultsMessage);
        const url = `https://api.inaturalist.org/v1/observations/species_counts` +
            `?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(long)}` +
            `&radius=25&per_page=30&locale=en`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Could not load local species.');
        const data = await response.json();
        renderSpeciesResults(data.results || []);
        resultsMessage.hidden = true;
    } catch {
        resultsMessage.hidden = false;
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

// geolocation code, copied from profile.js
document.getElementById('use-location').addEventListener('click', () => {
    navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
            lat.value = coords.latitude.toFixed(5);
            long.value = coords.longitude.toFixed(5);
        }
    );
});