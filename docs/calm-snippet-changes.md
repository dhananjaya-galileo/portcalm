# CALM-side changes needed (CALM staging) (Code Snippets plugin: "CALM Integration — Username Update + Offboarding")

PortCALM cannot do these two things through the standard WordPress REST API, so the
CALM snippet needs them. Applied and tested on CALM staging (snippet id 42).

Found 2026-12-04 by comparing PortCALM deactivate/reactivate with the CALM Resigned and
Rejoin processor tools.

## 1. Offboard must end login sessions (Resigned tool does: `sessions:kill`)
Tested on staging: a user with 2 sessions still had 2 after `calm_offboard_user()`.
In `calm_offboard_user()`, after step 3 (strip role), add:

```php
    // 3b. End all login sessions so a deactivated person is logged out everywhere
    if (class_exists('WP_Session_Tokens')) {
        $mgr = WP_Session_Tokens::get_instance($user_id);
        if ($mgr) { $mgr->destroy_all(); }
    }
    $log['sessions_destroyed'] = true;
```

## 2. New route to clear stale inactive markers (Rejoin tool does: `um_membership_status:cleared`, `user_status:cleared`)
PortCALM reactivation sets Status/account_status to Approved but cannot delete these two
meta rows (they are not REST-registered). Add a route (PortCALM calls it after
reactivating; a 404 is ignored, so this can ship before or after the PortCALM change):

```php
add_action('rest_api_init', function () {
    register_rest_route('calm/v1', '/users/(?P<id>\d+)/clear-inactive-meta', [
        'methods'  => 'POST',
        'callback' => function (WP_REST_Request $request) {
            $user_id = (int) $request['id'];
            if (!get_userdata($user_id)) {
                return new WP_Error('user_not_found', "No user found with ID {$user_id}", ['status' => 404]);
            }
            $cleared = [];
            foreach (['um_membership_status', 'user_status'] as $key) {
                if ((string) get_user_meta($user_id, $key, true) !== '') {
                    delete_user_meta($user_id, $key);
                    $cleared[] = $key;
                }
            }
            return ['success' => true, 'id' => $user_id, 'cleared' => $cleared];
        },
        'permission_callback' => function () { return current_user_can('edit_users'); },
    ]);
});
```
