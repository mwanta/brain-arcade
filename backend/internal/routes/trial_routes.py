"""HTTP routes for a level attempt's trials: JSON <-> models, then delegate to TrialHandler."""

from flask import Blueprint, jsonify, request

from internal.models.trial import RecordTrialsRequest


def create_trial_routes(trial_handler):
    bp = Blueprint(
        "trials", __name__, url_prefix="/api/game-plays/<int:play_id>/attempts/<int:attempt_id>/trials"
    )

    @bp.post("")
    def record_trials(play_id, attempt_id):
        """201 with the stored rows when created; 200 with them for an identical resend."""
        req = RecordTrialsRequest.parse(request.get_json(silent=True))
        result = trial_handler.record_trials(play_id, attempt_id, req)
        return jsonify(result.to_json()), 201 if result.created else 200

    @bp.get("")
    def list_trials(play_id, attempt_id):
        return jsonify([t.to_json() for t in trial_handler.list_trials(play_id, attempt_id)])

    return bp
