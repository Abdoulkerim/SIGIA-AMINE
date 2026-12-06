'use client'

import { useMemo, useState } from 'react'

type SchoolYear = { id: string; name: string; is_current: boolean }
type AcademicPeriod = { id: string; name: string; school_year_id: string; is_closed: boolean }
type SchoolClass = { id: string; name: string; code: string; school_year_id: string }
type Surah = { id: number; name_fr: string | null; name_ar: string }
type Teacher = { id: string; first_name: string; last_name: string; job_title: string | null }

export function TahfizAssessmentFields({
  years,
  periods,
  classes,
  surahs,
  teachers,
  initialYearId,
}: {
  years: SchoolYear[]
  periods: AcademicPeriod[]
  classes: SchoolClass[]
  surahs: Surah[]
  teachers: Teacher[]
  initialYearId: string
}) {
  const [schoolYearId, setSchoolYearId] = useState(initialYearId)
  const [periodId, setPeriodId] = useState('')
  const [classId, setClassId] = useState('')
  const availablePeriods = useMemo(
    () => periods.filter(period => period.school_year_id === schoolYearId && !period.is_closed),
    [periods, schoolYearId],
  )
  const availableClasses = useMemo(
    () => classes.filter(item => item.school_year_id === schoolYearId),
    [classes, schoolYearId],
  )

  return <>
    <label className="field">
      <span className="label">Année scolaire</span>
      <select
        className="select"
        name="schoolYearId"
        value={schoolYearId}
        onChange={event => {
          setSchoolYearId(event.target.value)
          setPeriodId('')
          setClassId('')
        }}
        required
      >
        <option value="">Choisir une année</option>
        {years.map(year => <option key={year.id} value={year.id}>{year.name}</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Période</span>
      <select
        className="select"
        name="periodId"
        value={periodId}
        onChange={event => setPeriodId(event.target.value)}
        required
        disabled={!schoolYearId || !availablePeriods.length}
      >
        <option value="">{availablePeriods.length ? 'Choisir une période' : 'Aucune période ouverte pour cette année'}</option>
        {availablePeriods.map(period => <option key={period.id} value={period.id}>{period.name}</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Classe</span>
      <select
        className="select"
        name="classId"
        value={classId}
        onChange={event => setClassId(event.target.value)}
        required
      >
        <option value="">{availableClasses.length ? 'Choisir une classe' : 'Aucune classe disponible pour cette année'}</option>
        {availableClasses.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Matière / sourate</span>
      <select className="select" name="surahId" required defaultValue="">
        <option value="">Sélectionner une sourate</option>
        {surahs.map(surah => (
          <option key={surah.id} value={surah.id}>
            {surah.name_fr ?? `Sourate ${surah.id}`} — {surah.name_ar}
          </option>
        ))}
      </select>
      <span className="field-hint">La sourate choisie sert de matière pour l’évaluation Tahfiz.</span>
    </label>
    <label className="field">
      <span className="label">Enseignant</span>
      <select className="select" name="teacherId" required defaultValue="">
        <option value="">Sélectionner</option>
        {teachers.map(teacher => (
          <option key={teacher.id} value={teacher.id}>
            {teacher.last_name} {teacher.first_name}{teacher.job_title ? ` — ${teacher.job_title}` : ''}
          </option>
        ))}
      </select>
    </label>
  </>
}
