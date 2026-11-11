import { Routes } from '@angular/router';
import { LabPage } from './lab-page';

export const routes: Routes = [
  { path: '', component: LabPage, data: { view: 'tree' }, title: 'Change Detection Lab' },
  { path: 'flow', component: LabPage, data: { view: 'flow' }, title: 'Change Detection Lab · Flow' },
  { path: '**', redirectTo: '' },
];
