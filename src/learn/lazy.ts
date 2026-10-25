import {lazy} from 'react'

// Unit 1's runs and questions load with its lesson view, not with the first screen.
export const UnitLessonView = lazy(() => import('./UnitLesson'))
