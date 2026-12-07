// placeholder list for species, adapted from MOCK_SIGHTINGS in profile.js
const MOCK_EXPLORE = [
    { _id: 'mock-1', species: 'Giraffe', location: { lat: -1.49, lng: 35.14 }},
    { _id: 'mock-2', species: 'Cheetah', location: { lat: -1.49, lng: 35.14 }},
    { _id: 'mock-3', species: 'Rhinoceros', location: { lat: -24.0, lng: 31.5 }},
    { _id: 'mock-4', species: 'Zebra', location: { lat: -2.33, lng: 34.83 }},
    { _id: 'mock-5', species: 'Nile Crocodile', location: { lat: -24.0, lng: 31.5 }},
    { _id: 'mock-6', species: 'Gazelle', location: { lat: -2.33, lng: 34.83 }}
];

const searchInputLat = document.getElementById('search-lat');
const searchInputLong = document.getElementById('search-long');
const searchUpdate = document.getElementById('search-update');
const searchError = document.getElementById('search-error');

function openJournal() {
    window.location = 'profile.html';
}

function updateExplore() {
    const queryLat = searchInputLat.value.trim();
    const queryLong = searchInputLong.value.trim();
    console.log(Number(queryLat) + ", " + Number(queryLong));
    // some input validation
    if (queryLat != '' && queryLong != '' && !Number.isNaN(Number(queryLat)) && !Number.isNaN(Number(queryLong))) {
        searchError.style.display = "none";
        const coordinates = queryLat + ',' + queryLong;
        document.getElementById('sighting-map').src = 'https://www.google.com/maps?q=' +
            encodeURIComponent(coordinates) + '&z=14&output=embed';
    } else {
        searchError.style.display = "block";
    }
    // document.getElementById('empty-state').hidden = matches.length !== 0;
}

searchUpdate.addEventListener('click', updateExplore);
document.getElementById('journal-button').addEventListener('click', openJournal);

// geolocation code, copied from profile.js
document.getElementById('use-location').addEventListener('click', () => {
    navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
            searchInputLat.value = coords.latitude.toFixed(5);
            searchInputLong.value = coords.longitude.toFixed(5);
        }
    );
});