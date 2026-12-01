"""HTTP routes for Lookalikes memory stats: a play's recognition scores and a player's
memory age. JSON <-> models, then delegate to MemoryStatsHandler."""

from flask import Blueprint, jsonify, request

from internal.models.memory_stats import MemoryAgeQuery


def create_memory_stats_routes(memory_stats_handler):
    bp = Blueprint("memory_stats", __name__, url_prefix="/api")

    @bp.get("/game-plays/<int:play_id>/recognition")
    def recognition(play_id):
        return jsonify(memory_stats_handler.recognition(play_id).to_json())

    @bp.get("/players/<int:player_id>/stats/memory-age")
    def memory_age(player_id):
        """?game_id=N (required). 200 with a `status` for every data situation."""
        query = MemoryAgeQuery.from_args(request.args.to_dict())
        return jsonify(memory_stats_handler.memory_age(player_id, query).to_json())

    return bp
