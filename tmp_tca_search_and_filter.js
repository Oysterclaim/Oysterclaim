jQuery(function($){
    //Getting current page path
    var currentPagePath = window.location.pathname;
    
    // Load page 1 as the default - Related to Search and Block Filter That Starts from ajaxurl var
    if(currentPagePath == "/start-class-action-search/"){ //Running the functional only if the current page path is not Saca
        cvf_load_all_posts(1, 'saca');
    }
    else{
        cvf_load_all_posts(1, '');
    }
    // Search and Filter Block Click Filters
    $('.btn-primary-form').click(function(){
        $('.clear-filter').show();
        $('.filter-post-list').fadeIn(1500);
        $('#cb8-post-library').fadeIn(1500);
        $(".hide-on-filter-button-click").fadeOut();
    });
    $('.clear-filter').click(function(){
        $(this).hide();
        $('.filter-post-list').fadeOut();
        $(".hide-on-filter-button-click").fadeIn();
        return false;
    });
    // Load more brands on click on template-all-brands.php
    $("#more_posts").on("click",function(){ // When btn is pressed.
        $("#more_posts").attr("disabled",true); // Disable the button, temp.
        load_posts();
    });

});

// URL for admin-ajax.php passing from category-search-feed.php
var ajaxurl = jQuery('#admin_url').text();

// Getting clicked element from pagination.
function getPageNum($this, searchType){
    var page = jQuery($this).attr('data-count'); // Getting page number from the clicked element 
    cvf_load_all_posts(page, searchType); // Loading the page from the page number 
    jQuery('html, body').animate({
        scrollTop: jQuery(".loading").offset().top - 100
    }, 1000);
};

// Creating the function to load posts with search and pagination
function cvf_load_all_posts(page, searchType){
    jQuery(".loading").fadeIn(); // showing the loading gif while getting the data
    var search = jQuery('#search-posts').val(); // Search Field Text that user entered
	let searchFilterText = jQuery("#search-filter-text").val(); // Search filter
	let searchActionType = jQuery("#search-action-type").val(); // Search Action Type
    var category_1 = jQuery('#categories-list').find(":selected").val(); // First Category dropdown selected value
    var category_2 = jQuery('#categories-list-1').find(":selected").val(); // Second Category dropdown selected value
    var category_3 = jQuery('#categories-list-2').find(":selected").val(); // Third Category dropdown selected value
    var current_cat = jQuery('#current_cat').text(); // Current post category
    var current_tag = jQuery('#current_tag').text(); // Current post tag
    var author_id = jQuery('#current_author').text(); // Current post Author
    var post_type = jQuery('#post_type').text(); // Current post category
		var post_ids  = jQuery("#search-stats").attr("data-post-ids");
		var cached_search  = jQuery("#search-stats").attr("data-search");
		var cached_search_action_type  = jQuery("#search-stats").attr("data-search-action-type");
    
    // Data to post with ajax request to cb8_primary_ajax_load_posts defined in function.php
    var data = {
        search: search,
        category_1: category_1,
        category_2: category_2,
        category_3: category_3,
        current_cat: current_cat,
        current_tag: current_tag,
        post_type:post_type,
        author_id:author_id,
        page: page,
        action: "cb14-search-and-filter",
				searchFilterText: searchFilterText,
				searchActionType: searchActionType,
				post_ids: post_ids,
				cached_search: cached_search,
				cached_search_action_type: cached_search_action_type,
				search_type: searchType
    };

    //  Sending the above data with ajax request to cb8_primary_ajax_load_posts defined in function.php
    jQuery.post(ajaxurl, data, function(response) {
        // If successful Append the data into our html container
        jQuery(".cb8-post-library-list").html(response);
        // End the transition
        jQuery(".loading").fadeOut();
    });
}

var pageNumber = 1;
function load_posts(){
    pageNumber++;
    var data = {
			pageNumber: pageNumber,
			action: "load-more-brands"
	};
    jQuery.ajax({
        type: "POST",
        dataType: "html",
        url: ajaxurl,
        data: data,
        success: function(data){
            if(data.length){
                jQuery(".brand-ajax-results").append(data);
                jQuery("#more_posts").attr("disabled",false);
            } else{
                jQuery("#more_posts").attr("disabled",true);
            }
        },
        error : function(jqXHR, textStatus, errorThrown) {
           console.log('Nothing Found');
        }

    });
    return false;
}
jQuery(function($){
    $('#search-posts').keypress(function (e) {
        var key = e.which;
        if(key == 13) {
           $('.btn-primary-form').click();
        }
    });
});