import '../testHelper';
import React from 'react';
import { Provider } from 'react-redux';
import configureMockStore from 'redux-mock-store';
import thunk from 'redux-thunk';

const { TextEncoder, TextDecoder } = require('util');

global.TextEncoder = global.TextEncoder || TextEncoder;
global.TextDecoder = global.TextDecoder || TextDecoder;
global.IS_REACT_ACT_ENVIRONMENT = true;

const { createRoot } = require('react-dom/client');
const { MemoryRouter } = require('react-router-dom');
const { act } = require('react-dom/test-utils');
const CourseAlerts = require('../../app/assets/javascripts/components/course/course_alerts').default;
const CourseApproval = require('../../app/assets/javascripts/components/course/course_approval').default;
const { CONFIRMATION_INITIATED } = require('../../app/assets/javascripts/constants');

jest.mock('../../app/assets/javascripts/actions/settings_actions', () => ({
  fetchSpecialUsers: jest.fn(() => ({ type: 'MOCK_FETCH_SPECIAL_USERS' }))
}));
jest.mock('../../app/assets/javascripts/actions/campaign_actions', () => ({
  fetchAllCampaigns: jest.fn(() => ({ type: 'MOCK_FETCH_CAMPAIGNS' })),
  addCampaign: jest.fn(() => ({ type: 'MOCK_ADD_CAMPAIGN' }))
}));
jest.mock('../../app/assets/javascripts/actions/tag_actions', () => ({
  fetchAllTags: jest.fn(() => ({ type: 'MOCK_FETCH_TAGS' })),
  addTag: jest.fn(() => ({ type: 'MOCK_ADD_TAG' })),
  removeTag: jest.fn(() => ({ type: 'MOCK_REMOVE_TAG' }))
}));
jest.mock('../../app/assets/javascripts/actions/course_actions', () => ({
  linkToSalesforce: jest.fn(() => ({ type: 'MOCK_LINK_SALESFORCE' })),
  updateCourse: jest.fn(course => ({ type: 'MOCK_UPDATE_COURSE', course })),
  persistCourse: jest.fn(slug => ({ type: 'MOCK_PERSIST_COURSE', slug }))
}));

describe('Course confirmation dialogs', () => {
  let container;
  let root;
  let originalConfirm;

  beforeEach(() => {
    originalConfirm = global.window.confirm;
    global.window.confirm = jest.fn();
  });

  afterEach(() => {
    if (root) {
      act(() => root.unmount());
      root = null;
    }
    if (container) {
      container.remove();
      container = null;
    }
    global.window.confirm = originalConfirm;
    jest.clearAllMocks();
  });

  it('uses initiateConfirm instead of window.confirm when dismissing a survey notification', async () => {
    const store = configureMockStore([thunk])({});
    const dismissNotification = jest.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root.render(
        <Provider store={store}>
          <MemoryRouter>
            <CourseAlerts
              userRoles={{ isAdvancedRole: false, isAdmin: false }}
              course={{
                slug: 'School/Course_(2026)',
                survey_notifications: [{ id: 77, survey_url: 'https://example.org/survey' }]
              }}
              courseAlerts={{}}
              weeks={[]}
              courseLinkParams=""
              usersLoaded={true}
              studentCount={1}
              updateCourse={jest.fn()}
              persistCourse={jest.fn()}
              dismissNotification={dismissNotification}
            />
          </MemoryRouter>
        </Provider>
      );
    });

    const dismissButton = Array.from(container.querySelectorAll('button'))
      .find(btn => btn.textContent === I18n.t('courses.dismiss_survey'));
    expect(dismissButton).toBeDefined();

    await act(async () => {
      dismissButton.click();
    });

    expect(global.window.confirm).not.toHaveBeenCalled();
    const confirmAction = store.getActions().find(a => a.type === CONFIRMATION_INITIATED);
    expect(confirmAction).toBeDefined();
    expect(confirmAction.confirmMessage).toBe(I18n.t('courses.dismiss_survey_confirm'));

    confirmAction.onConfirm();
    expect(dismissNotification).toHaveBeenCalledWith(77);
  });

  it('uses initiateConfirm instead of window.confirm when declining a course', async () => {
    const store = configureMockStore([thunk])({
      course: { slug: 'School/Course_(2026)', title: 'Course (2026)', submitted: true, start: '2026-01-01' },
      settings: { specialUsers: {} },
      users: { users: [] },
      campaigns: { campaigns: [], all_campaigns: [] },
      tags: { tags: [], allTags: [] },
      validations: { validations: {}, errorQueue: [] }
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root.render(
        <Provider store={store}>
          <CourseApproval />
        </Provider>
      );
    });

    const declineButton = Array.from(container.querySelectorAll('button'))
      .find(btn => btn.textContent === I18n.t('courses.decline_course'));
    expect(declineButton).toBeDefined();

    await act(async () => {
      declineButton.click();
    });

    expect(global.window.confirm).not.toHaveBeenCalled();
    const confirmAction = store.getActions().find(a => a.type === CONFIRMATION_INITIATED);
    expect(confirmAction).toBeDefined();
    expect(confirmAction.confirmMessage).toBe(I18n.t('courses.decline_course_confirm'));

    confirmAction.onConfirm();
    const actions = store.getActions();
    expect(actions).toContainEqual(expect.objectContaining({
      type: 'MOCK_UPDATE_COURSE',
      course: expect.objectContaining({
        slug: 'School/Course_(2026)',
        submitted: false,
        declined: true,
        flags: expect.objectContaining({ declined: true })
      })
    }));
    expect(actions).toContainEqual({ type: 'MOCK_PERSIST_COURSE', slug: 'School/Course_(2026)' });
  });
});
