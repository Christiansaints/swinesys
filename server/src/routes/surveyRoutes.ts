import { createCrudRouter } from './crudFactory';

const surveyRoutes = createCrudRouter('survey', ['start_date', 'end_date']);

export default surveyRoutes;
