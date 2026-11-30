from limits import Budget

DAY = 86400


def test_each_client_has_a_per_minute_allowance():
    budget = Budget(per_minute=2, per_day=100)
    assert [budget.allow("a", t) for t in (0, 1, 2)] == [True, True, False]
    assert budget.allow("b", 2)
    assert budget.allow("a", 60)  # the first one has aged out


def test_refused_requests_use_nothing():
    budget = Budget(per_minute=1, per_day=2)
    assert budget.allow("a", 0)
    for t in range(1, 30):
        assert not budget.allow("a", t)
    assert budget.allow("b", 30)


def test_the_daily_cap_holds_however_many_addresses_ask():
    budget = Budget(per_minute=10, per_day=3)
    assert [budget.allow(f"ip{i}", i) for i in range(5)] == [True, True, True, False, False]
    assert len(budget.recent) == 3  # refused addresses are not remembered
    assert budget.allow("ip9", DAY + 1)  # a new day starts afresh
