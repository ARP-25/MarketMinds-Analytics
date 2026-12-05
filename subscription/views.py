from django.shortcuts import render, redirect, get_object_or_404
from django.http import HttpResponse
from django.views.generic import ListView
from django.contrib import messages
from django.contrib.auth.decorators import login_required, user_passes_test
from .models import SubscriptionPlan
from checkout.models import ActiveSubscription


class GetStarted(ListView):
    """
    View class for displaying subscription plans.

    Retrieves and displays subscription plans using ListView.

    Attributes:
    - model: SubscriptionPlan model for retrieving data.
    - template_name: HTML template to render.
    - context_object_name: Name of the context object in the template.
    - paginate_by: Number of items to paginate per page.
    """
    model = SubscriptionPlan
    template_name = 'get_started.html'
    context_object_name = 'subscription_plans'
    paginate_by = 6  

    def get_queryset(self):
        return SubscriptionPlan.objects.order_by('id')



def membership(request):
    """Show available membership plans and the current user's entitlements."""
    plans = SubscriptionPlan.objects.filter(staged=True).order_by('id')
    active_plan_ids = []
    if request.user.is_authenticated:
        active_plan_ids = list(
            ActiveSubscription.objects.filter(
                user=request.user,
                status__in=['active', 'pending cancellation'],
                canceled_at__isnull=True,
            ).values_list('subscription_plan_id', flat=True)
        )

    bag_plan_ids = []
    for plan_id in request.session.get('bag_items', []):
        try:
            bag_plan_ids.append(int(plan_id))
        except (TypeError, ValueError):
            continue

    return render(request, 'subscription/membership.html', {
        'subscription_plans': plans,
        'active_plan_ids': active_plan_ids,
        'bag_plan_ids': bag_plan_ids,
    })
