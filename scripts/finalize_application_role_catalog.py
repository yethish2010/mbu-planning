from copy import copy
from openpyxl import load_workbook
from openpyxl.styles import Font, Alignment
from openpyxl.workbook.properties import CalcProperties

path = "outputs/application-role-catalog/Application_Role_Catalog.xlsx"
workbook = load_workbook(path)

workbook.calculation = workbook.calculation or CalcProperties()
workbook.calculation.calcMode = "autoNoTable"
workbook.calculation.iterate = True
workbook.calculation.fullCalcOnLoad = True
workbook.calculation.forceFullCalc = True

for worksheet in workbook.worksheets:
    for row in worksheet.iter_rows():
        for cell in row:
            if cell.value is None:
                continue
            font = copy(cell.font)
            font.name = "Aptos"
            cell.font = font
            alignment = copy(cell.alignment)
            alignment.vertical = "center"
            cell.alignment = alignment

workbook.save(path)
print(f"Finalized {path}")
