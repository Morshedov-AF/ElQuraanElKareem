# Books repo data

This folder holds the files that the app and the site download on first use.
Push this folder to the public GitHub repo:

<https://github.com/Morshedov-AF/ElQuraanElKareem>

The app reads files from:

`https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/...`

The repo must stay **public**. The default branch is **main**.

## Layout

```text
books/
  tafsir/
    mizan/{1..114,index}.jsonz
    qurtubi/{1..114,index}.jsonz
    majma/{1..114,index}.jsonz
    tibyan/{1..114,index}.jsonz
    burhan/{1..114,index}.jsonz
    safi/{1..114,index}.jsonz
    jalalayn/{1..114,index}.jsonz
    muyassar/{1..114,index}.jsonz
    en-sahih/{1..114,index}.jsonz
    en-pickthall/{1..114,index}.jsonz
    en-yusufali/{1..114,index}.jsonz
  mafatih/book.json
  nahj/book.json
```

## Push the files (one time)

Run these commands from this `books-repo` folder. Git will ask for your GitHub
login or a personal access token. No credential is stored in the project.

```bash
cd books-repo
git init -b main
git add .
git commit -m "Add book data for offline download"
git remote add origin https://github.com/Morshedov-AF/ElQuraanElKareem.git
git push -u origin main
```

## Update a book later

1. Replace the changed files in `books/`.
2. Commit and push:

```bash
git add .
git commit -m "Update books"
git push
```

Users keep their saved copy. To make the app fetch the new copy again, the
saved copy must be removed on the device (clear site data or app data).
