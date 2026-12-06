'use client'

import { useMemo, useState } from 'react'

export type FilterableStudent = {
  id: string
  first_name: string
  last_name: string
  student_number?: string | null
  gender?: string | null
}
export type StudentClassOption = { id: string; name: string; code?: string | null; education_stage?: string | null }
export type StudentEnrollmentOption = { student_id: string; class_id: string | null; education_stage?: string | null }

export function StudentFilterSelect({ students, classes, enrollments, name = 'studentId', label = 'Élève', required = true, includeGender = false, id, initialStage = '', hideStageFilter = false }: {
  students: FilterableStudent[]
  classes: StudentClassOption[]
  enrollments: StudentEnrollmentOption[]
  name?: string
  label?: string
  required?: boolean
  includeGender?: boolean
  id?: string
  initialStage?: string
  hideStageFilter?: boolean
}) {
  const [stage, setStage] = useState(initialStage)
  const [classId, setClassId] = useState('')
  const [gender, setGender] = useState('')
  const selectId = id ?? name
  const stages = useMemo(() => [...new Set(enrollments.map((item) => item.education_stage).filter((item): item is string => Boolean(item)))].sort(), [enrollments])
  const visibleClasses = useMemo(() => classes.filter((item) => !stage || enrollments.some((enrollment) => enrollment.class_id === item.id && enrollment.education_stage === stage)), [classes, enrollments, stage])
  const visibleStudents = useMemo(() => students.filter((student) => {
    const enrollment = enrollments.filter((item) => item.student_id === student.id)
    return (!stage || enrollment.some((item) => item.education_stage === stage)) && (!classId || enrollment.some((item) => item.class_id === classId)) && (!gender || (gender === 'other' ? !student.gender || student.gender === 'other' : student.gender === gender))
  }), [students, enrollments, stage, classId, gender])
  return <>
    {!hideStageFilter && stages.length > 1 ? <div className="field"><label className="label" htmlFor={`${selectId}-stage`}>Cycle</label><select className="select" id={`${selectId}-stage`} value={stage} onChange={(event) => { setStage(event.target.value); setClassId('') }}><option value="">Tous les cycles</option>{stages.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></div> : null}
    {classes.length ? <div className="field"><label className="label" htmlFor={`${selectId}-class`}>Classe</label><select className="select" id={`${selectId}-class`} value={classId} onChange={(event) => setClassId(event.target.value)}><option value="">Toutes les classes</option>{visibleClasses.map((item) => <option key={item.id} value={item.id}>{item.name}{item.code ? ` (${item.code})` : ''}</option>)}</select></div> : null}
    {includeGender ? <div className="field"><label className="label" htmlFor={`${selectId}-gender`}>Sexe</label><select className="select" id={`${selectId}-gender`} value={gender} onChange={(event) => setGender(event.target.value)}><option value="">Tous</option><option value="male">Garçon</option><option value="female">Fille</option><option value="other">Autre / non précisé</option></select></div> : null}
    <div className="field"><label className="label" htmlFor={selectId}>{label}{required ? ' *' : ''}</label><select className="select" id={selectId} name={name} required={required}><option value="">Choisir…</option>{visibleStudents.map((student) => <option key={student.id} value={student.id}>{student.student_number ? `${student.student_number} · ` : ''}{student.last_name} {student.first_name}</option>)}</select>{!visibleStudents.length ? <small>Aucun élève ne correspond aux filtres.</small> : null}</div>
  </>
}

export function StudentMultiSelect({ students, classes, enrollments, initialStage = '', hideStageFilter = false }: {
  students: FilterableStudent[]
  classes: StudentClassOption[]
  enrollments: StudentEnrollmentOption[]
  initialStage?: string
  hideStageFilter?: boolean
}) {
  const [stage, setStage] = useState(initialStage)
  const [classId, setClassId] = useState('')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const stages = useMemo(() => [...new Set(enrollments.map((item) => item.education_stage).filter((item): item is string => Boolean(item)))].sort(), [enrollments])
  const visibleClasses = useMemo(() => classes.filter((item) => !stage || enrollments.some((enrollment) => enrollment.class_id === item.id && enrollment.education_stage === stage)), [classes, enrollments, stage])
  const visibleStudents = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase()
    return students.filter((student) => {
      const studentEnrollments = enrollments.filter((item) => item.student_id === student.id)
      const matchesFilters = (!stage || studentEnrollments.some((item) => item.education_stage === stage))
        && (!classId || studentEnrollments.some((item) => item.class_id === classId))
      const name = `${student.last_name} ${student.first_name} ${student.student_number ?? ''}`.toLocaleLowerCase()
      return matchesFilters && (!normalizedSearch || name.includes(normalizedSearch))
    })
  }, [students, enrollments, stage, classId, search])
  const visibleIds = visibleStudents.map((student) => student.id)
  const visibleSet = new Set(visibleIds)
  const selectedSet = new Set(selectedIds)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id))
  const additionalVisibleCount = visibleIds.filter((id) => !selectedSet.has(id)).length
  const selectedOutsideVisibleCount = selectedIds.filter((id) => !visibleSet.has(id)).length
  const canSelectAllVisible = selectedOutsideVisibleCount + visibleIds.length <= 100

  function toggleAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((current) => current.filter((id) => !visibleSet.has(id)))
      return
    }
    setSelectedIds((current) => [...new Set([...current, ...visibleIds])])
  }

  return <div className="field" style={{gridColumn:'1 / -1'}}>
    {selectedIds.map((id) => <input key={id} type="hidden" name="studentIds" value={id} />)}
    <span className="label">Élèves à sélectionner *</span>
    <div className="grid grid-3">
      {!hideStageFilter && stages.length > 1 ? <label className="field"><span className="label">Cycle</span><select className="select" value={stage} onChange={(event) => { setStage(event.target.value); setClassId('') }}><option value="">Tous les cycles</option>{stages.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></label> : null}
      {classes.length ? <label className="field"><span className="label">Filtrer par classe</span><select className="select" value={classId} onChange={(event) => setClassId(event.target.value)}><option value="">Toutes les classes</option>{visibleClasses.map((item) => <option key={item.id} value={item.id}>{item.name}{item.code ? ` (${item.code})` : ''}</option>)}</select></label> : null}
      <label className="field"><span className="label">Rechercher</span><input className="input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nom, prénom ou matricule" /></label>
    </div>
    <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',margin:'8px 0'}}>
      <button className="button button-secondary" type="button" onClick={toggleAllVisible} disabled={!visibleIds.length || (!allVisibleSelected && !canSelectAllVisible)}>
        {allVisibleSelected ? 'Désélectionner les résultats' : 'Sélectionner les résultats'}
      </button>
      <button className="button button-secondary" type="button" onClick={() => setSelectedIds([])} disabled={!selectedIds.length}>Tout effacer</button>
      <span>{selectedIds.length} élève(s) sélectionné(s) (maximum 100)</span>
    </div>
    <div className="table-wrap" style={{maxHeight:280,overflowY:'auto'}}>
      <table><thead><tr><th>Choisir</th><th>Matricule</th><th>Élève</th><th>Classe actuelle</th></tr></thead><tbody>
        {visibleStudents.map((student) => {
          const currentClass = enrollments.find((enrollment) => enrollment.student_id === student.id)?.class_id
          const currentClassName = classes.find((item) => item.id === currentClass)?.name ?? '—'
          const checked = selectedSet.has(student.id)
          return <tr key={student.id}>
            <td><input type="checkbox" checked={checked} disabled={!checked && selectedIds.length >= 100} onChange={() => setSelectedIds((current) => checked ? current.filter((id) => id !== student.id) : [...current, student.id])} aria-label={`Sélectionner ${student.last_name} ${student.first_name}`} /></td>
            <td>{student.student_number ?? '—'}</td><td>{student.last_name} {student.first_name}</td><td>{currentClassName}</td>
          </tr>
        })}
        {!visibleStudents.length ? <tr><td colSpan={4}>Aucun élève ne correspond aux filtres.</td></tr> : null}
      </tbody></table>
    </div>
    {additionalVisibleCount > 0 && !canSelectAllVisible ? <small className="field-hint">La sélection groupée est limitée à 100 élèves.</small> : null}
  </div>
}
