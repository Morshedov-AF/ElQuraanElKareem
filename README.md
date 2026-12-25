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
  tajweed/riwayat_20.json
  tajweed/riwayatTajweed20.json
  tajweed/qurra_and_narrators_20.json
  history/islamicHistory12.json
  fiqh/fiqhEncyclopedia.json
  version.json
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
2. Change the `version` value in `books/version.json` (any new text, for example the date).
3. Commit and push:

```bash
git add .
git commit -m "Update books"
git push
```

When the app starts, it reads `books/version.json`. If the version is new, it
removes the old saved books. The app then downloads fresh copies when a book
is opened again. Users can also press «تحديث الكتب المحملة» in the «التنزيل»
tab of «الإعدادات» to remove their saved copies at once.
