# Department Package Template

Use one folder like this per department.

```text
Department_Package/
  MBU_Faculty_Profile.xlsm
  FacultyFiles/
  Archive/
```

After uploads, the macro will expand `FacultyFiles` automatically:

```text
Department_Package/
  MBU_Faculty_Profile.xlsm
  FacultyFiles/
    Department of Computer Science _ Engineering/
      CVs/
        FCS-1025_Dr. Ramesh Kumar_CV.pdf
      Photos/
        FCS-1025_Dr. Ramesh Kumar_Photo.jpg
  Archive/
```

## Recommended rollout

1. Create one parent folder per department.
2. Put the `.xlsm` workbook in that folder.
3. Keep the workbook closed when copying or moving the package.
4. Share or archive the whole parent folder, not only the workbook.

## Recommended button set

- `Upload CV`
- `Upload Photo`
- `Open CV`
- `Open Photo`
- `Open Faculty Folder`
- `Validate Row`

## Why this version is clean

- The workbook stays small because files are not embedded.
- Relative paths survive folder moves when the package is kept together.
- One coordinator can manage 50 to 250 faculty records comfortably.
- Photos and CVs remain normal files for website or document publishing later.
