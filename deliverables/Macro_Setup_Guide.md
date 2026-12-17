# Macro Setup Guide

Use this package as one department-level faculty collection kit.

## Folder layout

```text
MBU_Faculty_Department_Package/
  MBU_Faculty_Profile_Department_Package.xlsm
  FacultyProfileMacros.bas
  README_FIRST.md
  Macro_Setup_Guide.md
  FacultyFiles/
  Archive/
```

## Workflow

1. Fill faculty profile data in the workbook.
2. Select a cell in a faculty row.
3. Use `Upload CV` to save a PDF into the package folder.
4. Use `Upload Photo` to save a JPG/JPEG/PNG into the package folder.
5. Use `Open CV`, `Open Photo`, or `Open Faculty Folder` when needed.
6. Use `Validate Row` before sharing the completed department file.

## File storage behavior

The macro creates folders automatically like:

```text
FacultyFiles/
  Department_Name/
    CVs/
    Photos/
```

Example:

```text
FacultyFiles/
  Department of Computer Science _ Engineering/
    CVs/
      FCS-1025_Dr. Ramesh Kumar_CV.pdf
    Photos/
      FCS-1025_Dr. Ramesh Kumar_Photo.jpg
```

## Notes

- The workbook does not embed the real CV and photo files.
- It stores relative paths so the package can be moved as one folder.
- Use Microsoft Excel desktop on Windows for VBA support.
