import { useParams } from 'react-router-dom'
import PlanningPageFrame from './PlanningPageFrame'
import PlanningRulesContent from '../../components/planning/PlanningRulesContent'

export default function PlanningRulesPage() {
  const { id } = useParams()
  return <PlanningPageFrame render={onDrawerChange => <PlanningRulesContent key={id} curriculumId={id ?? ''} onDrawerChange={onDrawerChange} />} />
}
