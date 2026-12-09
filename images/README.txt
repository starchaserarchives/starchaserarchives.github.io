Starchaser Archives image folders

Place image files in the matching category folder, then add an entry to data/gallery.json.

Gallery item example:
{
    "title": "Stellar Apartments — Living Room",
    "category": "locations",
    "image": "images/locations/stellar-apartments-living-room.jpg",
    "alt": "The living room of the Stellar Apartments",
    "description": "A short optional caption."
}

Markdown image example (from a file inside content/rhealline/):
![The apartment living room](../../images/locations/stellar-apartments-living-room.jpg "Stellar Apartments — Living Room")

The gallery and reader resolve image paths from the project structure.
