type FinanceClassOption = {
  id: string
  name: string
  code: string | null
}

const cycleLabels: Record<string, string> = {
  maternelle: 'Maternelle',
  primaire: 'Primaire',
  secondaire: 'Secondaire',
  formation: 'Centre de formation',
  autre: 'Autre',
}

export function FinanceStudentFilters({
  cycles,
  classes,
  selectedCycle,
  selectedClassId,
}: {
  cycles: string[]
  classes: FinanceClassOption[]
  selectedCycle: string
  selectedClassId: string
}) {
  return (
    <form method="get" className="card grid grid-2" style={{ marginBottom: 16, alignItems: 'end' }}>
      <div className="field">
        <label className="label" htmlFor="finance-cycle-filter">Cycle</label>
        <select className="select" id="finance-cycle-filter" name="cycle" defaultValue={selectedCycle}>
          <option value="">Tous les cycles</option>
          {cycles.map((cycle) => (
            <option key={cycle} value={cycle}>{cycleLabels[cycle] ?? cycle}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="label" htmlFor="finance-class-filter">Classe</label>
        <select className="select" id="finance-class-filter" name="classId" defaultValue={selectedClassId}>
          <option value="">Toutes les classes</option>
          {classes.map((schoolClass) => (
            <option key={schoolClass.id} value={schoolClass.id}>
              {schoolClass.name}{schoolClass.code ? ` (${schoolClass.code})` : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="actions">
        <button className="button button-primary" type="submit">Filtrer</button>
        <a className="button button-secondary" href="?">Effacer les filtres</a>
      </div>
    </form>
  )
}
